import operator

from typing import Annotated, Literal, TypedDict
from langgraph.graph import MessagesState
from pydantic import BaseModel, Field


InteractionStyle = Literal[
    "patient_respectful",
    "neutral",
    "rushed",
    "forceful",
    "distressed",
]

ResidentEmotion = Literal[
    "guarded",
    "confused",
    "anxious",
    "calm",
    "trusting",
    "upset",
]

ShowerPosition = Literal[
    "refusing",
    "uncertain",
    "considering",
    "agreed",
]

ConversationStage = Literal[
    "opening",
    "conversation",
    "trainer_redirect",
    "feedback",
    "completed",
]


class ResidentState(TypedDict, total=False):
    emotion: ResidentEmotion
    trust_score: int
    shower_position: ShowerPosition
    last_concern: str


class SpeechMetrics(TypedDict, total=False):
    word_count: int
    speaking_duration: float
    words_per_minute: float
    filler_words: dict[str, int]
    long_pause_count: int
    stt_confidence: float


class TurnObservation(TypedDict, total=False):
    interaction_style: InteractionStyle
    evidence: str
    consent_respected: bool
    dignity_respected: bool
    offered_choice: bool
    acknowledged_feelings: bool
    distress_detected: bool


class FeedbackReport(TypedDict, total=False):
    strengths: list[str]
    improvements: list[str]
    consent_feedback: str
    dignity_feedback: str
    spoken_summary: str


class TurnAnalysis(BaseModel):
    is_scorable: bool = Field(
        description=(
            "False for greetings, thanks, acknowledgements, unclear fragments "
            "or turns containing no care-related behaviour."
        )
    )
    interaction_style: InteractionStyle
    consent_respected: bool
    dignity_respected: bool
    offered_choice: bool
    acknowledged_feelings: bool
    distress_detected: bool
    should_end: bool


class FeedbackOutput(BaseModel):
    strengths: list[str]
    improvements: list[str]
    consent_feedback: str
    dignity_feedback: str
    spoken_summary: str


class MargaretState(MessagesState, total=False):
    session_id: str

    stage: ConversationStage
    turn_count: int
    max_turns: int

    current_transcript: str
    speech_metrics: SpeechMetrics

    resident: ResidentState

    current_observation: TurnObservation

    # Every turn is appended, not overwritten
    turn_observations: Annotated[
        list[TurnObservation],
        operator.add,
    ]

    response_text: str
    should_end: bool
    trainer_required: bool

    final_feedback: FeedbackReport
