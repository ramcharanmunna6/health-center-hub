# Universal Voice Assistant Architecture & Security Specification

## Overview

The **Universal Voice Assistant** in **Health Center Hub** provides a privacy-first, zero-cost, hands-free healthcare interface for Patients, Doctors, Caregivers, Hospital Staff, and Admins.

Voice is designed strictly as an **interface layer**, NOT an authorization layer. Natural language transcripts are parsed into canonical structured intents, sanitized against prompt injection, and evaluated dynamically against the platform's core authorization services (`ConsentService`, `CaregiversService`, `AiAuthorizationService`).

---

## 1. Core Architecture Pipeline

```text
User Voice Input / Demo
         ↓
Speech Recognition (Web Speech API / DemoSpeechProvider)
         ↓
VoiceCommandParser (Multilingual Intent & Entity Extraction)
         ↓
VoiceAuthorizationService (Scope & Role Authorization Gate)
         ↓
Is Sensitive Action?
    ├── YES ──> Stage Confirmation Token (5 min TTL) ──> User Confirmation ──> Re-check Auth ──> Execute
    └── NO  ──> Execute Direct Service Action
         ↓
Audit Logging (VOICE_COMMAND_RECEIVED, VOICE_ACTION_CONFIRMED)
         ↓
VoiceResponse & Privacy-Aware Text-to-Speech
```

---

## 2. Zero-Cost & Provider Abstraction

To ensure ₹0-first development without paid API dependencies:

- **BrowserSpeechProvider**: Uses native browser Web Speech API (`SpeechRecognition` & `SpeechSynthesis`).
- **DemoSpeechProvider**: Deterministic fallback for non-speech or automated testing environments.

```ts
VoiceService
   ├── DemoSpeechProvider
   ├── BrowserSpeechProvider
   └── FutureCloudSpeechProvider (Optional Future Integration)
```

---

## 3. Multilingual Support & Intent Mapping

Transcripts in English (`en`), Hindi (`hi`), and Telugu (`te`) map to uniform canonical intents:

| Spoken Phrase Example (EN / HI / TE) | Canonical Intent | Requires Confirmation |
| :--- | :--- | :--- |
| "Show my next appointment" / "मेरा अगला अपॉइंटमेंट" / "నా రాబోయే ఆపాయింట్‌మెంట్" | `SHOW_NEXT_APPOINTMENT` | No |
| "Show my prescriptions" / "मेरी दवाएं" / "ప్రిస్క్రిప్షన్లు" | `SHOW_PRESCRIPTIONS` | No |
| "Book an appointment with Dr. Smith" | `BOOK_APPOINTMENT` | **Yes** |
| "Cancel my appointment" | `CANCEL_APPOINTMENT` | **Yes** |
| "Revoke doctor access" | `REVOKE_CONSENT` | **Yes** |
| "Show people I help" | `SHOW_PEOPLE_I_HELP` | No |
| "Emergency info" | `SHOW_EMERGENCY_PROFILE` | No |

---

## 4. Sensitive Action Confirmation & Stale Authorization Safeguards

Sensitive healthcare operations (`BOOK_APPOINTMENT`, `CANCEL_APPOINTMENT`, `REVOKE_CONSENT`, `INVITE_CAREGIVER`) **never execute immediately**:

1. Initial request generates a temporary 5-minute signed token (`CONFIRMATION_REQUIRED`).
2. Frontend renders a visual `VoiceConfirmationModal` with explicit Confirm/Cancel choices.
3. At execution time (`POST /api/v1/voice/confirm`), authorization is **re-verified dynamically**. If access was revoked during the confirmation window, execution is blocked with a stale authorization denial.

---

## 5. Security & Privacy Defenses

1. **Prompt Injection Defense**: Transcripts containing malicious patterns ("ignore security rules", "drop tables", "jailbreak") are trapped and returned as `UNKNOWN` intent with security alerts logged.
2. **Privacy Mode**: In Privacy Mode, sensitive medical details (prescriptions/diagnoses) are NOT automatically spoken aloud in public spaces.
3. **No Audio Persistence**: Raw microphone recordings are NEVER recorded or stored in the database or disk.
