import { Injectable } from '@nestjs/common';
import { VoiceCommand, VoiceIntent, VoiceLanguage } from '../voice.types';

@Injectable()
export class DemoSpeechProvider {
  /**
   * Parse demo voice inputs deterministically for automated tests or headless environments.
   */
  parseTranscript(transcript: string, language: VoiceLanguage = VoiceLanguage.ENGLISH): VoiceCommand {
    const text = transcript.toLowerCase().trim();

    // Sensitive command matching
    if (text.includes('cancel my appointment') || text.includes('appointment cancel') || text.includes('ఆపాయింట్‌మెంట్ రద్దు చేయండి') || text.includes('अपॉइंटमेंट रद्द करें')) {
      return {
        intent: VoiceIntent.CANCEL_APPOINTMENT,
        entities: {},
        confidence: 0.95,
        language,
        requiresConfirmation: true,
        rawTranscript: transcript,
        confirmationMessage: 'Are you sure you want to cancel your upcoming appointment?',
      };
    }

    if (text.includes('book an appointment') || text.includes('book my appointment') || text.includes('ఆపాయింట్‌మెంట్ బుక్ చేయండి') || text.includes('अपॉइंटमेंट बुक करें')) {
      return {
        intent: VoiceIntent.BOOK_APPOINTMENT,
        entities: {},
        confidence: 0.95,
        language,
        requiresConfirmation: true,
        rawTranscript: transcript,
        confirmationMessage: 'Would you like to proceed with booking this appointment?',
      };
    }

    if (text.includes('revoke consent') || text.includes('revoke doctor access') || text.includes('సమ్మతిని ఉపసంహరించుకోండి') || text.includes('सहमति वापस लें')) {
      return {
        intent: VoiceIntent.REVOKE_CONSENT,
        entities: {},
        confidence: 0.95,
        language,
        requiresConfirmation: true,
        rawTranscript: transcript,
        confirmationMessage: 'Are you sure you want to revoke this consent access?',
      };
    }

    // Information retrieval matching
    if (text.includes('next appointment') || text.includes('my appointments') || text.includes('నా రాబోయే ఆపాయింట్‌మెంట్') || text.includes('मेरा अगला अपॉइंटमेंट')) {
      return {
        intent: VoiceIntent.SHOW_NEXT_APPOINTMENT,
        entities: {},
        confidence: 0.98,
        language,
        requiresConfirmation: false,
        rawTranscript: transcript,
      };
    }

    if (text.includes('prescriptions') || text.includes('medications') || text.includes('నా ప్రిస్క్రిప్షన్లు') || text.includes('मेरी दवाइयां')) {
      return {
        intent: VoiceIntent.SHOW_PRESCRIPTIONS,
        entities: {},
        confidence: 0.96,
        language,
        requiresConfirmation: false,
        rawTranscript: transcript,
      };
    }

    if (text.includes('people i help') || text.includes('my dependents') || text.includes('నేను సహాయం చేసే వ్యక్తులు') || text.includes('जिन लोगों की मैं मदद करता हूं')) {
      return {
        intent: VoiceIntent.SHOW_PEOPLE_I_HELP,
        entities: {},
        confidence: 0.95,
        language,
        requiresConfirmation: false,
        rawTranscript: transcript,
      };
    }

    if (text.includes('emergency info') || text.includes('emergency profile') || text.includes('అత్యవసర సమాచారం') || text.includes('आपातकालीन जानकारी')) {
      return {
        intent: VoiceIntent.SHOW_EMERGENCY_PROFILE,
        entities: {},
        confidence: 0.98,
        language,
        requiresConfirmation: false,
        rawTranscript: transcript,
      };
    }

    // Default unknown
    return {
      intent: VoiceIntent.UNKNOWN,
      entities: {},
      confidence: 0.3,
      language,
      requiresConfirmation: false,
      rawTranscript: transcript,
    };
  }
}
