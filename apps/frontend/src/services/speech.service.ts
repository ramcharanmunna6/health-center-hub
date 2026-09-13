export enum SpeechLanguage {
  ENGLISH = 'en-US',
  HINDI = 'hi-IN',
  TELUGU = 'te-IN',
}

export class SpeechService {
  private recognition: any = null;
  private synthesis: SpeechSynthesis | null = null;
  private isListening = false;
  private privacyMode = true; // Default: Ask before speaking sensitive health info aloud

  constructor() {
    if (typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (SpeechRecognition) {
        this.recognition = new SpeechRecognition();
        this.recognition.continuous = false;
        this.recognition.interimResults = true;
        this.recognition.lang = SpeechLanguage.ENGLISH;
      }

      if ('speechSynthesis' in window) {
        this.synthesis = window.speechSynthesis;
      }
    }
  }

  /**
   * Returns whether native browser speech recognition is supported.
   */
  isSupported(): boolean {
    return this.recognition !== null;
  }

  /**
   * Sets listening language (en-US, hi-IN, te-IN).
   */
  setLanguage(lang: 'en' | 'hi' | 'te') {
    if (!this.recognition) return;
    switch (lang) {
      case 'hi':
        this.recognition.lang = SpeechLanguage.HINDI;
        break;
      case 'te':
        this.recognition.lang = SpeechLanguage.TELUGU;
        break;
      default:
        this.recognition.lang = SpeechLanguage.ENGLISH;
        break;
    }
  }

  /**
   * Sets Privacy Mode toggle state.
   */
  setPrivacyMode(enabled: boolean) {
    this.privacyMode = enabled;
  }

  /**
   * Starts listening for spoken input.
   */
  startListening(
    onResult: (transcript: string, isFinal: boolean) => void,
    onError: (error: string) => void,
    onEnd: () => void,
  ) {
    if (!this.recognition) {
      onError('Web Speech API is not supported in this browser. Using Demo Speech fallback.');
      return;
    }

    if (this.isListening) return;

    this.recognition.onresult = (event: any) => {
      let interim = '';
      let final = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          final += transcript;
        } else {
          interim += transcript;
        }
      }

      onResult(final || interim, Boolean(final));
    };

    this.recognition.onerror = (event: any) => {
      this.isListening = false;
      onError(event.error || 'Speech recognition error');
    };

    this.recognition.onend = () => {
      this.isListening = false;
      onEnd();
    };

    try {
      this.recognition.start();
      this.isListening = true;
    } catch (e: any) {
      this.isListening = false;
      onError(e.message || 'Could not start microphone listener');
    }
  }

  /**
   * Stops listening.
   */
  stopListening() {
    if (this.recognition && this.isListening) {
      this.recognition.stop();
      this.isListening = false;
    }
  }

  /**
   * Speaks a response string via browser Text-To-Speech (SpeechSynthesis).
   * Respects Privacy Mode setting (asks before reading sensitive health info aloud).
   */
  speak(text: string, isSensitive = false, lang: 'en' | 'hi' | 'te' = 'en') {
    if (!this.synthesis) return;

    // Privacy Guard: In Privacy Mode, avoid speaking sensitive diagnosis/prescriptions aloud in public environments
    let textToSpeak = text;
    if (isSensitive && this.privacyMode) {
      textToSpeak = 'You have healthcare information available. Would you like me to read the details aloud?';
    }

    this.synthesis.cancel(); // Stop ongoing speech

    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    switch (lang) {
      case 'hi':
        utterance.lang = SpeechLanguage.HINDI;
        break;
      case 'te':
        utterance.lang = SpeechLanguage.TELUGU;
        break;
      default:
        utterance.lang = SpeechLanguage.ENGLISH;
        break;
    }

    utterance.rate = 0.95;
    utterance.pitch = 1.0;

    this.synthesis.speak(utterance);
  }
}
