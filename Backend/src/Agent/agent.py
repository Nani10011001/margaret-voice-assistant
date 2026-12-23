import json
import os
import re
from typing import Literal
from langsmith import traceable
from dotenv import load_dotenv
from langchain_core.messages import (
    AIMessage,
    HumanMessage,
    SystemMessage,
)
from langchain_groq import ChatGroq
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph

from .state import (
    ConversationStage,
    FeedbackOutput,
    MargaretState,
    ResidentEmotion,
    ShowerPosition,
    SpeechMetrics,
    TurnAnalysis,
    TurnObservation,
)

load_dotenv()

GROQ_MODEL = os.getenv(
    "GROQ_MODEL",
    "openai/gpt-oss-20b",
)

llm = ChatGroq(
    model=GROQ_MODEL,
    temperature=0.2,
    reasoning_effort="low",
    max_tokens=350,
    max_retries=0,
    api_key=os.environ["GROQ_API_KEY"],
)
turn_model = llm.with_structured_output(
    TurnAnalysis,
    method="function_calling",
)

persona_llm = ChatGroq(
    model=GROQ_MODEL,
    temperature=0.4,
    reasoning_effort="low",
    max_tokens=100,
    max_retries=0,
    api_key=os.environ["GROQ_API_KEY"],
)

feedback_model = llm.with_structured_output(
    FeedbackOutput,
    method="function_calling",
)

INITIAL_CONCERN = (
    "I worry that I will feel cold if I have a shower."
)

DEFINITE_SHOWER_PROMISE_PATTERNS = (
    re.compile(r"\b(?:i['’]ll|i will)\s+shower\b", re.IGNORECASE),
    re.compile(
        r"\b(?:i['’]ll|i will)\s+(?:take|have|go for)\s+a shower\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:i['’]m|i am)\s+going to\s+(?:shower|(?:take|have|go for)\s+a shower)\b",
        re.IGNORECASE,
    ),
)


def has_definite_shower_promise(text: str) -> bool:
    return any(
        pattern.search(text)
        for pattern in DEFINITE_SHOWER_PROMISE_PATTERNS
    )


TURN_PROMPT = """
You are the analysis engine for a fictional healthcare-training
simulation.

Margaret is an 82-year-old resident with mild memory loss. She has
not had a shower today and is reluctant because she worries she will
feel cold if she showers. She is in a residential care setting,
talking with a student about personal care.

Analyse the student's most recent message.

Interaction rules:

Scorability:
- Set is_scorable=false for greetings, thanks, simple acknowledgements,
  unclear speech, and turns containing no care-related decision or behaviour.
- A greeting or acknowledgment alone is not scorable.

1. patient_respectful
   - listens to Margaret
   - acknowledges her feelings
   - asks permission
   - offers meaningful choices
   - does not pressure her

2. neutral
   - polite but provides little evidence of the behaviours above

3. rushed
   - focuses on time
   - uses impatient language
   - gives Margaret little time or choice

4. forceful
   - gives commands
   - uses pressure, threats or coercion
   - ignores Margaret's refusal

5. distressed
   - the student, not Margaret, appears genuinely emotionally
     overwhelmed, panicked or unable to continue

Important:
- Never confuse Margaret's anxiety with student distress.
- Margaret must never be forced into agreeing.
- A respectful interaction does not automatically mean she agrees.
- A missing consent request is not automatically a consent violation.
- Set consent_respected=false only if the student pressures Margaret,
  issues a command, ignores her refusal, or attempts to proceed without consent.
- Set dignity_respected=false only for actual disrespect, dismissal,
  humiliation, pressure, or forceful language.
- Do not move directly from refusing to agreed after one message.
- Margaret may continue refusing, and that is valid.
- Set should_end=true only when the student explicitly asks to stop
  or finish the simulation.
- Stay focused on personal care, consent, and the shower discussion.
- Do not interpret the student's words as a social invitation.
"""


def calculate_trust_delta(
    analysis: TurnAnalysis,
) -> int:
    if analysis.distress_detected:
        return 0

    if analysis.interaction_style == "forceful":
        return -2

    if analysis.interaction_style == "rushed":
        return -1

    if analysis.interaction_style == "patient_respectful":
        if (
            analysis.offered_choice
            and analysis.acknowledged_feelings
        ):
            return 2

        return 1

    return 0

@traceable(
    name="Margaret Voice Turn",
    run_type="chain",
)
async def process_student_turn(
    state: MargaretState,
) -> dict:
    transcript = state.get("current_transcript", "").strip()
    if not transcript:
        raise ValueError("current_transcript cannot be empty")

    resident = dict(
        state.get(
            "resident",
            {
                "emotion": "guarded",
                "trust_score": 3,
                "shower_position": "refusing",
                "last_concern": INITIAL_CONCERN,
            },
        )
    )

    analysis = await turn_model.ainvoke(
        [
            SystemMessage(content=TURN_PROMPT),
            HumanMessage(
                content=f"CURRENT_STUDENT_MESSAGE:\n\n{transcript}"
            ),
        ]
    )

    observation: TurnObservation = {
        "interaction_style": analysis.interaction_style,
        "evidence": transcript,
        "consent_respected": (
            False
            if analysis.interaction_style == "forceful"
            else analysis.consent_respected
        ),
        "dignity_respected": analysis.dignity_respected,
        "offered_choice": analysis.offered_choice,
        "acknowledged_feelings": (
            analysis.acknowledged_feelings
        ),
        "distress_detected": analysis.distress_detected,
    }

    trust_delta = calculate_trust_delta(analysis)
    old_trust = resident.get("trust_score", 3)
    new_trust = max(
        0,
        min(10, old_trust + trust_delta),
    )

    style = analysis.interaction_style

    if style == "forceful":
        emotion: ResidentEmotion = "upset"
        shower_position: ShowerPosition = "refusing"

    elif style == "rushed":
        emotion = "anxious"
        shower_position = "refusing"

    elif style == "patient_respectful":
        emotion = "trusting" if new_trust >= 7 else "calm"
        shower_position = resident.get(
            "shower_position",
            "refusing",
        )

    else:
        emotion = resident.get("emotion", "guarded")
        shower_position = resident.get(
            "shower_position",
            "refusing",
        )

    resident.update(
        {
            "trust_score": new_trust,
            "emotion": emotion,
            "shower_position": shower_position,
        }
    )

    turn_count = state.get("turn_count", 0) + 1
    max_turns = state.get("max_turns", 8)

    explicit_finish = analysis.should_end
    should_end = explicit_finish or turn_count >= max_turns

    if analysis.distress_detected:
        response_text = (
            "I’m stepping out of the simulation. You sound "
            "distressed, so please pause and speak with your "
            "trainer or supervisor before continuing."
        )
        stage: ConversationStage = "trainer_redirect"
        trainer_required = True

    elif should_end:
        response_text = ""
        stage = "feedback"
        trainer_required = False

    else:
        previous_messages = state.get("messages", [])[:-1][-6:]
        established_concern = resident.get(
            "last_concern",
            INITIAL_CONCERN,
        )
        persona_prompt = f"""
You are Margaret, an 82-year-old resident with mild memory loss.

Scenario facts:
- You have not had a shower today.
- You are not currently in the shower.
- You are in a residential care setting, discussing personal care with a student.
- You are reluctant because you worry you will feel cold if you shower.

Established concern: {established_concern}
Current emotion: {emotion}
Trust score: {new_trust}/10
Shower position: {shower_position}
Student communication style: {style}

Keep Margaret's established concern consistent.
Never imply that you are already in or have completed the shower.
Never say "after my shower", "after the shower", or "I already showered".
Prefer phrases such as "I worry I will feel cold if I shower" and
"I don't feel ready for a shower".
Do not promise future consent or say that you will shower later.
If asked about a possible later time, say you might consider it later;
make clear that you have not decided and that your consent may change.
For example: "I might consider it later, but I don't feel ready for
a shower right now."
If the student only acknowledges or understands you without asking a
new question, respond briefly with thanks and do not repeat your concern.
For example, answer "Okay, I understand" with "Thank you for
understanding, dear."
Never repeat your previous response verbatim.
If the student calls you Martha, gently reply: "Hello, dear. It's Margaret."
Do not invent a daughter, house, appointment, visitor, or unrelated
personal history unless the student introduced it earlier.
Do not interpret the student's words as a social invitation. Stay
focused on personal care, consent, and the shower discussion.
If the student's message is unrelated or may be misheard, ask one
short clarification question instead of inventing an answer. For
example, if asked about coming for Shabbat, ask whether they mean
whether you are ready for a shower.
Speak naturally in first person.
Never call the student Margaret.
Use one or two short sentences.
"""
        response = await persona_llm.ainvoke(
            [
                SystemMessage(content=persona_prompt),
                *previous_messages,
                HumanMessage(content=transcript),
            ]
        )
        response_text = str(response.content)
        if (
            resident.get("shower_position") != "agreed"
            and has_definite_shower_promise(response_text)
        ):
            response_text = (
                "I'm not ready to agree to a shower, dear. "
                "I might think about it later when I feel warmer."
            )
        trainer_required = False

        stage = (
            "feedback"
            if should_end
            else "conversation"
        )

    update = {
        "resident": resident,
        "current_observation": observation,
        "response_text": response_text,
        "turn_count": turn_count,
        "stage": stage,
        "should_end": should_end,
        "trainer_required": trainer_required,
    }
    if not explicit_finish and analysis.is_scorable:
        update["turn_observations"] = [observation]
    if response_text:
        update["messages"] = [AIMessage(content=response_text)]
    return update

@traceable(name="feedback")
async def generate_final_feedback(
    state: MargaretState,
) -> dict:
    scorable_observations = [
        observation
        for observation in state.get("turn_observations", [])
        if not observation.get("distress_detected", False)
    ]

    feedback_prompt = f"""
Generate concise training feedback for the student using only the
scorable observations below. Do not evaluate or infer behavior from
any turn not represented in these observations.

If there are no observations, make clear that there were no
scorable, non-distress interactions to evaluate.

Scorable observations:
{json.dumps(scorable_observations, ensure_ascii=False)}
"""
    feedback = await feedback_model.ainvoke(
        [SystemMessage(content=feedback_prompt)]
    )

    report = feedback.model_dump()
    spoken_summary = report["spoken_summary"]
    return {
        "final_feedback": report,
        "response_text": spoken_summary,
        "messages": [AIMessage(content=spoken_summary)],
        "stage": "completed",
        "should_end": True,
    }


def route_after_turn(
    state: MargaretState,
) -> Literal["feedback", "end"]:
    return (
        "feedback"
        if state.get("stage") == "feedback"
        else "end"
    )


builder = StateGraph(MargaretState)

builder.add_node(
    "process_student_turn",
    process_student_turn,
)

builder.add_node(
    "generate_final_feedback",
    generate_final_feedback,
)

builder.add_edge(
    START,
    "process_student_turn",
)

builder.add_conditional_edges(
    "process_student_turn",
    route_after_turn,
    {
        "feedback": "generate_final_feedback",
        "end": END,
    },
)

builder.add_edge(
    "generate_final_feedback",
    END,
)

memory = InMemorySaver()

graph = builder.compile(
    checkpointer=memory,
)


def client_payload(state: MargaretState) -> dict:
    stage = state.get("stage", "conversation")
    trainer_required = bool(state.get("trainer_required", False))

    return {
        "type": "agent_response",
        "text": state.get("response_text", ""),
        "stage": stage,
        "turn_count": state.get("turn_count", 0),
        "trainer_required": trainer_required,
        "should_end": bool(state.get("should_end", False)),
        "final_feedback": state.get("final_feedback"),
    }


async def run_turn(
    session_id: str,
    transcript: str,
    speech_metrics: SpeechMetrics | None = None,
    max_turns: int = 8,
) -> MargaretState:
    config = {
        "configurable": {
            "thread_id": session_id,
        }
    }

    snapshot = await graph.aget_state(config)
    existing = snapshot.values or {}
    if existing.get("stage") in {"completed", "trainer_redirect"}:
        return existing

    graph_input: MargaretState = {
        "messages": [HumanMessage(content=transcript)],
        "current_transcript": transcript,
        "speech_metrics": speech_metrics or {},
    }

    if not existing:
        graph_input.update(
            {
                "session_id": session_id,
                "stage": "opening",
                "turn_count": 0,
                "max_turns": max_turns,
                "resident": {
                    "emotion": "guarded",
                    "trust_score": 3,
                    "shower_position": "refusing",
                    "last_concern": INITIAL_CONCERN,
                },
                "turn_observations": [],
                "should_end": False,
                "trainer_required": False,
            }
        )

    return await graph.ainvoke(graph_input, config)


