/**
 * Shared accessibility helpers for Bengali/English voice search (SpeechRecognition)
 * and text-to-speech guidance (SpeechSynthesis), with graceful fallbacks when
 * browser or Android WebView speech services are unavailable.
 */

export interface VoiceRecognitionController {
  stop: () => void;
}

export function isVoiceSearchSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  );
}

export function startVoiceRecognition(opts: {
  lang: 'bn-IN' | 'en-IN';
  onResult: (transcript: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): VoiceRecognitionController | null {
  if (typeof window === 'undefined') {
    opts.onError('Voice search is unavailable on this device.');
    opts.onEnd();
    return null;
  }

  const SpeechRecognitionCtor =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SpeechRecognitionCtor) {
    opts.onError(
      opts.lang === 'bn-IN'
        ? 'এই ব্রাউজার বা ডিভাইসে ভয়েস সার্চ সমর্থিত নয়। অনুগ্রহ করে টাইপ করে খুঁজুন।'
        : 'Voice search is not supported on this browser or device. Please type to search.'
    );
    opts.onEnd();
    return null;
  }

  try {
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = opts.lang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    recognition.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript;
      if (typeof transcript === 'string' && transcript.trim()) {
        opts.onResult(transcript.trim());
      }
    };

    recognition.onerror = (event: any) => {
      const code = String(event?.error || '');
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        opts.onError(
          opts.lang === 'bn-IN'
            ? 'মাইক্রোফোন অনুমতি দেওয়া হয়নি। সেটিংস থেকে চালু করুন বা টাইপ করে খুঁজুন।'
            : 'Microphone permission was denied. Please enable it or type to search.'
        );
      } else if (code === 'no-speech') {
        opts.onError(
          opts.lang === 'bn-IN'
            ? 'কোনো কথা শোনা যায়নি। আবার চেষ্টা করুন।'
            : 'No speech detected. Please try again.'
        );
      } else if (code !== 'aborted') {
        opts.onError(
          opts.lang === 'bn-IN'
            ? 'ভয়েস সার্চ এখন কাজ করছে না। অনুগ্রহ করে টাইপ করে খুঁজুন।'
            : 'Voice search is temporarily unavailable. Please type to search.'
        );
      }
    };

    recognition.onend = () => {
      opts.onEnd();
    };

    recognition.start();
    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {
          // ignore if already stopped
        }
      }
    };
  } catch {
    opts.onError(
      opts.lang === 'bn-IN'
        ? 'ভয়েস সার্চ চালু করা যায়নি। অনুগ্রহ করে টাইপ করে খুঁজুন।'
        : 'Unable to start voice search. Please type to search.'
    );
    opts.onEnd();
    return null;
  }
}

export function isSpeechSynthesisSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance !== 'undefined';
}

export function stopSpeaking(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function speakGuidance(opts: {
  text: string;
  lang?: 'bn-IN' | 'en-IN';
  onStart?: () => void;
  onEnd?: () => void;
  onUnavailable?: (message: string) => void;
}): boolean {
  if (!isSpeechSynthesisSupported()) {
    opts.onUnavailable?.(
      opts.lang === 'bn-IN'
        ? 'এই ডিভাইসে অডিও পাঠ্য সুবিধা পাওয়া যাচ্ছে না। নিচের লেখা পড়ুন।'
        : 'Audio guidance is not supported on this device. Please read the text guide.'
    );
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(opts.text);
    const targetLang = opts.lang || 'bn-IN';
    utterance.lang = targetLang;
    utterance.rate = 0.94;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices?.() || [];
    const matchingVoice =
      voices.find((v) => v.lang?.toLowerCase() === targetLang.toLowerCase()) ||
      voices.find((v) => v.lang?.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase()));
    if (matchingVoice) {
      utterance.voice = matchingVoice;
    }

    utterance.onstart = () => opts.onStart?.();
    utterance.onend = () => opts.onEnd?.();
    utterance.onerror = () => {
      opts.onEnd?.();
      opts.onUnavailable?.(
        targetLang === 'bn-IN'
          ? 'বাংলা ভয়েস এখন পাওয়া যাচ্ছে না। নিচের লেখা পড়ে নিন।'
          : 'Voice playback is unavailable right now.'
      );
    };

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    opts.onUnavailable?.(
      opts.lang === 'bn-IN'
        ? 'অডিও চালু করা যায়নি। নিচের লেখা পড়ে নিন।'
        : 'Unable to play audio guidance right now.'
    );
    return false;
  }
}
