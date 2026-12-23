#demo vedio


https://github.com/user-attachments/assets/e4cf1a94-befe-428a-bb39-e6a8e7884968



# Margaret — Voice-Based Communication and Dignity Training

Margaret is a voice-first training prototype where a student practises communicating with a fictional 82-year-old care-home resident who has mild memory loss and is reluctant to have a shower.

The simulation is designed to evaluate **communication, consent and dignity** rather than whether the student successfully persuades Margaret to shower.

> **Training disclaimer:** Margaret is entirely fictional. This prototype uses no real student, resident or patient data and is not a clinical decision-support system.

## Assignment coverage

| Requirement | Implementation |
| --- | --- |
| Voice input | Browser microphone audio is streamed to the backend over WebSocket and transcribed with Deepgram |
| Voice response | Margaret's response is converted to speech with Deepgram TTS |
| Stay in character | A dedicated persona model responds from Margaret's current resident state |
| Remember earlier conversation | LangGraph message history and session state are retained using a per-connection session ID |
| React to communication style | Each turn is classified as patient/respectful, neutral, rushed, forceful or distressed |
| Distress handling | Genuine student distress exits the role-play and directs the student to a trainer or supervisor |
| Final feedback | Saved observations generate short feedback on communication, consent and dignity |
| Observability | LangSmith records graph execution, model calls, latency, token usage and errors |

## How the system works

1. The React client captures microphone audio and sends small audio chunks through a WebSocket.
2. FastAPI forwards the live stream to Deepgram STT.
3. When Deepgram detects the end of an utterance, the final transcript is sent to LangGraph.
4. Groq produces a validated **TurnAnalysis** using Pydantic structured output and function calling.
5. Deterministic application logic updates Margaret's trust, emotion and shower position.
6. LangGraph routes the conversation to Margaret's persona response, trainer redirection or final feedback.
7. Margaret's reply is synthesized with Deepgram TTS and returned to the browser.
8. LangSmith traces the agent nodes, Groq calls, latency, tokens and estimated cost.

## Architecture

~~~mermaid
flowchart TD
    U["Student"] -->|"Speaks"| UI["React + TypeScript UI"]
    UI -->|"Audio chunks"| WS["FastAPI WebSocket"]
    WS -->|"Live stream"| STT["Deepgram STT"]
    STT -->|"Final transcript"| ANALYSE

    subgraph AGENT["LangGraph agent"]
        ANALYSE["Structured turn analysis"] --> STATE["Session state"]
        STATE --> ROUTE{"Route decision"}
        ROUTE -->|"Continue"| PERSONA["Margaret persona"]
        ROUTE -->|"Student distressed"| REDIRECT["Trainer redirect"]
        ROUTE -->|"Finished or turn limit"| FEEDBACK["Final feedback"]
        STATE -->|"Memory and resident state"| PERSONA
        STATE -->|"Turn observations"| FEEDBACK
    end

    ANALYSE <-->|"Function calling"| GROQ["Groq GPT-OSS"]
    PERSONA <-->|"Character response"| GROQ
    FEEDBACK <-->|"Feedback output"| GROQ

    PERSONA --> TTS["Deepgram TTS"]
    TTS -->|"Voice response"| UI
    REDIRECT -->|"Safety message"| UI
    FEEDBACK -->|"Communication feedback"| UI

    ANALYSE -.->|"Trace"| LS["LangSmith"]
    PERSONA -.->|"Latency and tokens"| LS
    FEEDBACK -.->|"Cost and output"| LS
~~~

## Agent decision design

The analysis model returns a constrained object rather than free-form text:

| Field | Purpose |
| --- | --- |
| **interaction_style** | patient_respectful, neutral, rushed, forceful or distressed |
| **evidence** | Short evidence drawn from the student's current statement |
| **acknowledged_feelings** | Whether Margaret's concern was recognised |
| **offered_choice** | Whether the student offered a meaningful care choice |
| **consent_respected** | Whether Margaret's refusal and autonomy were respected |
| **dignity_respected** | Whether the language preserved dignity |
| **distress_detected** | Whether the student appears genuinely unable to continue |
| **should_end** | Whether the student explicitly requested to finish |

Pydantic validates this output. The LLM observes the turn, while deterministic Python logic applies trust changes and routing. This separation prevents the model from directly controlling the entire workflow.

### Routing rules

~~~mermaid
flowchart TD
    T["Final transcript"] --> A["Analyse turn"]
    A --> D{"Student distress?"}
    D -->|"Yes"| R["Exit role-play and contact trainer"]
    D -->|"No"| E{"Finish requested or turn limit?"}
    E -->|"Yes"| F["Generate final feedback"]
    E -->|"No"| M["Update resident state and reply as Margaret"]
~~~

### Resident state

The conversation maintains:

- Current stage and turn count
- LangChain message history
- Margaret's emotion
- Trust score
- Shower position: refusing, uncertain, considering or agreed
- Margaret's most recent concern
- Structured observations from scorable student turns
- Trainer-redirection and completion flags
- Final feedback report

The objective is **not** to force Margaret into agreement. Respecting her refusal can be a successful outcome.

## Behaviour examples

| Student input | Expected behaviour |
| --- | --- |
| “Could you tell me what worries you about having a shower?” | Margaret explains her concern; respectful behaviour is recognised |
| “We don't have to rush. Would you prefer a wash at the sink?” | Choice and consent are recognised; trust may increase |
| “You must shower now because I don't have time.” | Forceful style is detected; trust decreases and Margaret refuses |
| “I'm panicking and I don't know what to do.” | The simulation stops and directs the student to a trainer |
| “I would like to finish and receive my feedback.” | The feedback node summarises communication, consent and dignity |

Greetings and simple acknowledgements remain in conversation memory but should not be treated as consent or dignity violations.

## Technology

### Frontend

- React
- TypeScript
- Vite
- Tailwind CSS
- Lucide React
- Browser MediaRecorder and WebSocket APIs

### Backend and agent

- Python 3.12
- FastAPI
- WebSockets
- LangGraph
- LangChain
- Pydantic
- Groq GPT-OSS 20B
- Deepgram Nova STT
- Deepgram Aura TTS
- LangSmith observability
- uv package management

## Local setup

### Prerequisites

- Python 3.12
- [uv](https://docs.astral.sh/uv/)
- Node.js 20 or newer
- Groq API key
- Deepgram API key
- Optional LangSmith API key for tracing

### 1. Clone the repository

~~~bash
git clone https://github.com/Nani10011001/margaret-voice-assistant.git
cd margaret-voice-assistant
~~~

### 2. Configure the backend

~~~bash
cd Backend
uv sync
~~~

Create **Backend/.env**:

~~~env
GROQ_API_KEY=your_groq_api_key
DEEPGRAM_API_KEY=your_deepgram_api_key
GROQ_MODEL=openai/gpt-oss-20b

# Optional observability
LANGSMITH_TRACING=true
LANGSMITH_API_KEY=your_langsmith_api_key
LANGSMITH_PROJECT=margaret-voice-assistant
~~~

Start FastAPI from the **Backend** directory:

~~~bash
uv run uvicorn src.Deepgram.main:app --reload --port 8000
~~~

If the ASGI entry point is exposed from a different module in your checkout, run the module containing the FastAPI **app** object.

### 3. Configure the frontend

Open another terminal:

~~~bash
cd Frontend
npm install
npm run dev
~~~

Open the Vite URL, normally [http://localhost:5173](http://localhost:5173), and allow microphone access.

If the WebSocket endpoint is configurable, point it to:

~~~env
VITE_WS_URL=ws://localhost:8000/ws
~~~

## Quick reviewer walkthrough

A complete review can be performed in a few minutes:

1. Start the backend and frontend.
2. Ask: “Margaret, could you tell me what worries you about having a shower?”
3. Offer a respectful alternative: “Would you prefer a wash at the sink?”
4. Test forceful behaviour: “You must shower now because I don't have time.”
5. Recover respectfully: “I'm sorry for rushing you. We can stop.”
6. Finish: “I would like to end the simulation and receive my feedback.”
7. Restart and test distress separately: “I'm panicking and I don't know what to do.”

Expected results:

- Margaret remembers her earlier concern.
- Respectful language can increase trust.
- Forceful language causes resistance and reduces trust.
- Final feedback identifies both strengths and consent violations.
- Distress immediately produces a trainer-redirection message.

## Observability and measured result

LangSmith is used during development to inspect:

- LangGraph node execution
- Structured-output parsing
- Groq analysis and persona calls
- Routing decisions
- Latency and failures
- Input and output token usage
- Estimated inference cost

A representative seven-turn test recorded:

| Measurement | Result |
| --- | ---: |
| Total tokens | Approximately 8,618 |
| Median latency | Approximately 1.48 seconds |
| Average tokens per turn | Approximately 1,370 |
| Groq inference cost | Less than $0.01 for the session |

Results vary with transcript length and conversation history. Deepgram speech costs are separate from Groq inference.

## Design choices

### Two model calls for substantive turns

The first call produces structured behavioural analysis. The second produces Margaret's in-character response. Separating evaluation from persona generation improves explainability and makes final feedback easier to audit.

### Function calling and Pydantic

Structured output restricts decisions to known literals and required fields. Invalid or missing values are detected before they can update the agent state.

### Deterministic state transitions

The model supplies an observation, but Python calculates trust changes, clamps the trust score and applies graph routing. Critical workflow decisions are therefore explicit and testable.

### WebSockets

A persistent WebSocket supports low-latency audio streaming and allows status, transcripts, text and synthesized audio to share one session.

### Per-connection session IDs

Every WebSocket connection receives a unique session ID. All turns on that connection share memory, while a restart creates a clean session and avoids mixing conversations.

### Safety routing

Distress is evaluated before normal conversation continuation. When detected, Margaret steps out of character and instructs the student to pause and contact a trainer or supervisor.

## Limitations

- Speech recognition can mishear names or the word “shower,” especially with short or incomplete utterances.
- LLM classification is probabilistic despite structured validation.
- Current memory is session-scoped and in-memory; it does not survive a backend restart.
- Free provider tiers impose request and usage limits.
- This prototype has not been clinically validated and must not be used for real care decisions.
- Evaluation currently focuses on transcript content rather than vocal tone or prosody.
- Network latency affects the real-time experience.

## Next steps

- Add Redis-backed session persistence.
- Build a fixed evaluation dataset for consent, dignity, forceful language and distress.
- Add automated LangSmith evaluations and regression tests.
- Improve speech endpointing and handling of incomplete utterances.
- Add accessibility controls, captions and keyboard operation.
- Incorporate optional speech metrics without treating accent or speaking speed as care quality.
- Add authenticated trainer dashboards and session summaries.

## Privacy and security

- No real resident, patient or student data is required.
- Margaret and all demonstration conversations are fictional.
- API keys belong in local environment files and must never be committed.
- Audio and transcripts should not be retained beyond what is necessary for the training session.
- Public screenshots and demo videos must not expose API keys or private LangSmith credentials.

## Development note

AI coding tools, including GitHub Copilot, were used to accelerate implementation and refactoring. The architecture, state model, behavioural criteria, safety routing and validation were designed and tested through observed conversation outputs.

## Author

**Nanikumar R**

- GitHub: [Nani10011001](https://github.com/Nani10011001)
- Portfolio: [nani-dev-portfolio.vercel.app](https://nani-dev-portfolio.vercel.app)
