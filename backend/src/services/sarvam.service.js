/**
 * src/services/sarvam.service.js
 *
 * Service layer for Sarvam AI API integrations.
 *
 * This file provides wrapper functions for:
 *   - Text-to-Speech (TTS): bulbul:v3 — streaming WebSocket
 *   - Speech-to-Text (STT): saaras:v3 — streaming WebSocket
 *
 * Both APIs use WebSocket-based streaming as per Sarvam API docs:
 *   TTS: https://docs.sarvam.ai/api-reference-docs/api-guides-tutorials/text-to-speech/streaming-api
 *   STT: https://docs.sarvam.ai/api-reference-docs/api-guides-tutorials/speech-to-text/streaming-api
 *
 * Milestone 1 scope:
 *   - Wrappers are fully wired to real Sarvam endpoints
 *   - TTS returns audio buffer (base64 chunks assembled)
 *   - STT accepts a WAV buffer and returns transcript string
 *   - Full streaming integration (chunked playback, VAD loop) is Milestone 2
 *
 * Audio format notes:
 *   - STT accepts WAV or raw PCM only (NOT webm/mp3/ogg)
 *   - Frontend records at 16kHz WAV via MediaRecorder (see useMediaRecorder hook)
 *   - TTS outputs WAV audio chunks
 */

const WebSocket = require('ws');
const config = require('../config');

// ─── TTS ─────────────────────────────────────────────────────────────────────

/**
 * Converts text to speech using Sarvam's bulbul:v3 streaming WebSocket API.
 *
 * Protocol:
 *   1. Open WebSocket connection to Sarvam TTS endpoint
 *   2. Send config message (speaker, language, codec settings)
 *   3. Send text message with the content to synthesise
 *   4. Send flush message to force processing
 *   5. Collect audio chunks until completion event
 *   6. Return assembled audio buffer
 *
 * @param {string} text - The text to synthesise
 * @param {string} language - 'en' or 'hi'
 * @returns {Promise<Buffer>} Raw audio buffer (WAV format)
 */
async function textToSpeech(text, language = 'en') {
  return new Promise((resolve, reject) => {
    const { ttsApiKey, ttsWsUrl, tts } = config.sarvam;
    const speaker = tts.speakers[language] || tts.speakers.en;
    const targetLanguageCode = language === 'hi' ? 'hi-IN' : 'en-IN';

    // Sarvam TTS WebSocket — authenticate via api-subscription-key header
    const ws = new WebSocket(ttsWsUrl, {
      headers: {
        'api-subscription-key': ttsApiKey,
      },
    });

    const audioChunks = [];
    let isComplete = false;

    ws.on('open', () => {
      // Step 1: Send config message — MUST be first message after connection
      const configMessage = {
        type: 'config',
        data: {
          speaker,
          target_language_code: targetLanguageCode,
          pace: tts.pace,
          min_buffer_size: 50,
          max_chunk_length: 200,
          output_audio_codec: tts.outputAudioCodec,
          output_audio_bitrate: tts.outputAudioBitrate,
        },
      };
      ws.send(JSON.stringify(configMessage));

      // Step 2: Send the text to synthesise
      const textMessage = {
        type: 'text',
        data: text,
      };
      ws.send(JSON.stringify(textMessage));

      // Step 3: Flush to force immediate processing without waiting for silence
      const flushMessage = { type: 'flush' };
      ws.send(JSON.stringify(flushMessage));
    });

    ws.on('message', (data) => {
      try {
        // Messages can be JSON (events) or binary (audio chunks)
        if (Buffer.isBuffer(data)) {
          // Raw audio binary chunk
          audioChunks.push(data);
        } else {
          const message = JSON.parse(data.toString());

          if (message.type === 'audio' && message.data?.audio) {
            // Base64-encoded audio chunk — decode and collect
            const audioBuffer = Buffer.from(message.data.audio, 'base64');
            audioChunks.push(audioBuffer);
          } else if (
            message.type === 'event' &&
            message.data?.event_type === 'final'
          ) {
            // Completion event — all audio has been sent
            isComplete = true;
            ws.close();
          }
        }
      } catch (err) {
        // Non-JSON binary data is treated as raw audio
        if (Buffer.isBuffer(data)) {
          audioChunks.push(data);
        }
      }
    });

    ws.on('close', () => {
      if (audioChunks.length === 0) {
        reject(new Error('TTS: No audio data received from Sarvam API'));
        return;
      }
      // Assemble all chunks into a single buffer
      resolve(Buffer.concat(audioChunks));
    });

    ws.on('error', (error) => {
      reject(new Error(`TTS WebSocket error: ${error.message}`));
    });

    // Safety timeout — prevent hanging connections
    setTimeout(() => {
      if (!isComplete) {
        ws.terminate();
        if (audioChunks.length > 0) {
          // Return partial audio if we have some data
          resolve(Buffer.concat(audioChunks));
        } else {
          reject(new Error('TTS: Connection timed out with no audio data'));
        }
      }
    }, 30000); // 30s timeout
  });
}

// ─── STT ─────────────────────────────────────────────────────────────────────

/**
 * Transcribes speech audio using Sarvam's saaras:v3 streaming WebSocket API.
 *
 * Protocol:
 *   1. Open WebSocket connection to Sarvam STT endpoint (with model/mode/language params)
 *   2. Send base64-encoded WAV audio data
 *   3. Listen for transcript message
 *   4. Return transcription string
 *
 * @param {Buffer} audioBuffer - WAV audio buffer (16kHz, mono recommended)
 * @param {string} language - 'en' or 'hi'
 * @returns {Promise<{ transcript: string, confidence: number|null }>}
 *
 * IMPORTANT: Only WAV and raw PCM formats are supported.
 * The frontend useMediaRecorder hook must capture audio in WAV format.
 */
async function speechToText(audioBuffer, language = 'en') {
  return new Promise((resolve, reject) => {
    const { sttApiKey, sttWsUrl, stt } = config.sarvam;
    const languageCode = stt.languageCodes[language] || stt.languageCodes.en;

    // Build WebSocket URL with connection parameters as query params
    const wsUrl = new URL(sttWsUrl);
    wsUrl.searchParams.set('model', stt.model);
    wsUrl.searchParams.set('mode', stt.mode);
    wsUrl.searchParams.set('language_code', languageCode);
    wsUrl.searchParams.set('sample_rate', stt.sampleRate.toString());
    wsUrl.searchParams.set('input_audio_codec', stt.inputAudioCodec);
    wsUrl.searchParams.set(
      'high_vad_sensitivity',
      stt.highVadSensitivity.toString()
    );
    wsUrl.searchParams.set('vad_signals', stt.vadSignals.toString());

    const ws = new WebSocket(wsUrl.toString(), {
      headers: {
        'api-subscription-key': sttApiKey,
      },
    });

    let transcript = '';
    let isResolved = false;

    ws.on('open', () => {
      // Send audio as base64-encoded string
      const audioBase64 = audioBuffer.toString('base64');

      const transcribeMessage = {
        audio: audioBase64,
        encoding: 'audio/wav',
        sample_rate: stt.sampleRate,
      };
      ws.send(JSON.stringify(transcribeMessage));
    });

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());

        if (message.type === 'transcript' && message.text) {
          // Final transcription result
          transcript = message.text;
          isResolved = true;
          ws.close();
        } else if (message.type === 'speech_start') {
          // VAD detected speech beginning — informational, no action needed
        } else if (message.type === 'speech_end') {
          // VAD detected speech ending — transcript should follow
        }
      } catch (err) {
        // Ignore non-JSON messages
      }
    });

    ws.on('close', () => {
      resolve({
        transcript: transcript || '',
        // Confidence scoring is available in some Sarvam response formats
        // — to be wired in Milestone 2 for retry logic
        confidence: null,
      });
    });

    ws.on('error', (error) => {
      reject(new Error(`STT WebSocket error: ${error.message}`));
    });

    // Safety timeout
    setTimeout(() => {
      if (!isResolved) {
        ws.terminate();
        resolve({
          transcript: transcript || '',
          confidence: null,
        });
      }
    }, 30000); // 30s timeout
  });
}

// ─── Language code helper ─────────────────────────────────────────────────────

/**
 * Returns the BCP-47 language code for a given app language key.
 * Extendable for future language additions (Milestone 2+).
 *
 * @param {string} language - App language key ('en' | 'hi')
 * @returns {string} BCP-47 code e.g. 'en-IN', 'hi-IN'
 */
function getLanguageCode(language) {
  const codes = {
    en: 'en-IN',
    hi: 'hi-IN',
    // Future: 'bn': 'bn-IN', 'ta': 'ta-IN', etc.
  };
  return codes[language] || 'en-IN';
}

module.exports = {
  textToSpeech,
  speechToText,
  getLanguageCode,
};
