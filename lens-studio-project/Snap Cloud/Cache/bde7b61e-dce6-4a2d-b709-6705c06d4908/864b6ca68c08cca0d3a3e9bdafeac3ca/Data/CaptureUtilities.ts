import { SnapCloudRequirements } from './SnapCloudRequirements';
import { createClient } from 'SupabaseClient.lspkg/supabase-snapcloud';

/**
 * Shared utilities for video and audio capture operations
 * Used by both individual and composite capture/streaming scripts
 */

/**
 * Video capture utility - handles camera setup and frame capture
 */
export class VideoCaptureUtility {
  private cameraModule: CameraModule = require('LensStudio:CameraModule');
  private cameraTexture: Texture;
  private cameraTextureProvider: CameraTextureProvider;
  private enableDebugLogs: boolean;

  constructor(enableDebugLogs: boolean = true) {
    this.enableDebugLogs = enableDebugLogs;
  }

  /**
   * Initialize camera for capture
   */
  initializeCamera(): boolean {
    try {
      this.log("Initializing camera for capture...");

      // Create camera request
      const cameraRequest = CameraModule.createCameraRequest();
      cameraRequest.cameraId = CameraModule.CameraId.Default_Color;

      // Request camera texture
      this.cameraTexture = this.cameraModule.requestCamera(cameraRequest);
      this.cameraTextureProvider = this.cameraTexture.control as CameraTextureProvider;

      this.log("Camera initialized successfully");
      return true;

    } catch (error) {
      this.logError(`Failed to initialize camera: ${error}`);
      return false;
    }
  }

  /**
   * Capture current frame as base64
   */
  async captureFrame(quality: number = 70): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.cameraTexture) {
        reject(new Error("Camera not initialized"));
        return;
      }

      try {
        const compressionQuality = quality > 70 ?
          CompressionQuality.HighQuality :
          CompressionQuality.IntermediateQuality;

        Base64.encodeTextureAsync(
          this.cameraTexture,
          (encodedString: string) => {
            resolve(encodedString);
          },
          () => {
            reject(new Error("Frame capture failed"));
          },
          compressionQuality,
          EncodingType.Jpg
        );
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Get camera texture for streaming (onNewFrame subscription)
   */
  getCameraTexture(): Texture {
    return this.cameraTexture;
  }

  /**
   * Get camera texture provider for frame events
   */
  getCameraTextureProvider(): CameraTextureProvider {
    return this.cameraTextureProvider;
  }

  /**
   * Upload frame to Supabase Storage
   */
  async uploadFrameToStorage(
    supabaseClient: any,
    storageBucket: string,
    sessionId: string,
    frameNumber: number,
    frameData: string,
    timestamp: number,
    storageFolder: string = "video-frames"
  ): Promise<boolean> {
    try {
      const fileName = `${storageFolder}/${sessionId}/frame_${String(frameNumber).padStart(5, '0')}.jpg`;

      // Convert base64 to binary for upload
      const binaryData = this.base64ToUint8Array(frameData);

      const { data, error } = await supabaseClient.storage
        .from(storageBucket)
        .upload(fileName, binaryData, {
          contentType: 'image/jpeg',
          upsert: true
        });

      if (error) {
        this.logError(`Frame upload failed: ${JSON.stringify(error)}`);
        return false;
      }

      this.log(`✅ Frame ${frameNumber} uploaded successfully`);
      return true;

    } catch (error) {
      this.logError(`Failed to upload frame ${frameNumber}: ${error}`);
      return false;
    }
  }

  /**
   * Convert base64 to Uint8Array for upload
   */
  private base64ToUint8Array(base64: string): Uint8Array {
    // Manual base64 decoding for Lens Studio
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const lookup = new Uint8Array(256);
    for (let i = 0; i < chars.length; i++) {
      lookup[chars.charCodeAt(i)] = i;
    }

    let bufferLength = base64.length * 0.75;
    const len = base64.length;
    let p = 0;

    if (base64[len - 1] === '=') {
      bufferLength--;
      if (base64[len - 2] === '=') {
        bufferLength--;
      }
    }

    const bytes = new Uint8Array(bufferLength);

    for (let i = 0; i < len; i += 4) {
      const encoded1 = lookup[base64.charCodeAt(i)];
      const encoded2 = lookup[base64.charCodeAt(i + 1)];
      const encoded3 = lookup[base64.charCodeAt(i + 2)];
      const encoded4 = lookup[base64.charCodeAt(i + 3)];

      bytes[p++] = (encoded1 << 2) | (encoded2 >> 4);
      bytes[p++] = ((encoded2 & 15) << 4) | (encoded3 >> 2);
      bytes[p++] = ((encoded3 & 3) << 6) | (encoded4 & 63);
    }

    return bytes;
  }

  private log(message: string) {
    if (this.enableDebugLogs) {
      print(`[VideoCaptureUtility] ${message}`);
    }
  }

  private logError(message: string) {
    print(`[VideoCaptureUtility] ERROR: ${message}`);
  }
}

/**
 * Audio capture utility - handles microphone setup and audio capture
 */
export class AudioCaptureUtility {
  private microphoneControl: MicrophoneAudioProvider;
  private audioBuffer: Float32Array[] = [];
  private numberOfSamples: number = 0;
  private enableDebugLogs: boolean;

  constructor(enableDebugLogs: boolean = true) {
    this.enableDebugLogs = enableDebugLogs;
  }

  /**
   * Initialize audio with microphone asset
   */
  initializeAudio(microphoneAsset: AudioTrackAsset, sampleRate: number = 44100): boolean {
    try {
      this.log("Initializing audio for capture...");

      if (!microphoneAsset) {
        this.logError("MicrophoneAsset not provided");
        return false;
      }

      // Initialize microphone control and set sample rate
      this.microphoneControl = microphoneAsset.control as MicrophoneAudioProvider;
      this.microphoneControl.sampleRate = sampleRate;

      this.log(`Audio initialized - Sample rate: ${sampleRate}Hz`);
      return true;

    } catch (error) {
      this.logError(`Failed to initialize audio: ${error}`);
      return false;
    }
  }

  /**
   * Start audio recording
   */
  startRecording(): boolean {
    if (!this.microphoneControl) {
      this.logError("Audio not initialized");
      return false;
    }

    try {
      this.microphoneControl.start();
      this.audioBuffer = [];
      this.numberOfSamples = 0;
      this.log("Audio recording started");
      return true;
    } catch (error) {
      this.logError(`Failed to start recording: ${error}`);
      return false;
    }
  }

  /**
   * Stop audio recording
   */
  stopRecording(): boolean {
    if (!this.microphoneControl) {
      return false;
    }

    try {
      this.microphoneControl.stop();
      this.log("Audio recording stopped");
      return true;
    } catch (error) {
      this.logError(`Failed to stop recording: ${error}`);
      return false;
    }
  }

  /**
   * Process audio frame (call this from UpdateEvent)
   */
  processAudioFrame(): Float32Array | null {
    if (!this.microphoneControl) return null;

    let frameSize: number = this.microphoneControl.maxFrameSize;
    let audioFrame = new Float32Array(frameSize);

    // Get audio frame shape
    const audioFrameShape = this.microphoneControl.getAudioFrame(audioFrame);

    // If no audio data, return early
    if (audioFrameShape.x === 0) {
      return null;
    }

    // Reduce the subarray size to the actual data
    audioFrame = audioFrame.subarray(0, audioFrameShape.x);

    // Update samples count
    this.numberOfSamples += audioFrameShape.x;

    // Add to buffer
    this.audioBuffer.push(audioFrame);

    return audioFrame;
  }

  /**
   * Get and clear current audio buffer as combined array
   */
  getAndClearAudioBuffer(): Uint8Array {
    const combinedData = this.combineAudioFrames(this.audioBuffer);
    this.audioBuffer = [];
    this.numberOfSamples = 0;
    return combinedData;
  }

  /**
   * Get current audio buffer without clearing
   */
  getCurrentAudioBuffer(): Float32Array[] {
    return [...this.audioBuffer];
  }

  /**
   * Clear audio buffer
   */
  clearAudioBuffer(): void {
    this.audioBuffer = [];
    this.numberOfSamples = 0;
  }

  /**
   * Check if enough samples for chunk
   */
  hasEnoughSamplesForChunk(chunkDurationMs: number, sampleRate: number): boolean {
    const chunkSamples = (chunkDurationMs / 1000) * sampleRate;
    return this.numberOfSamples >= chunkSamples;
  }

  /**
   * Upload audio chunk to Supabase Storage
   */
  async uploadAudioToStorage(
    supabaseClient: any,
    storageBucket: string,
    sessionId: string,
    chunkNumber: number,
    audioData: Uint8Array,
    timestamp: number,
    storageFolder: string = "audio-recordings"
  ): Promise<boolean> {
    try {
      // Save as WAV file (like AudioCaptureUploader) instead of raw
      const fileName = `${storageFolder}/${sessionId}/audio_chunk_${chunkNumber}.wav`;

      const { data, error } = await supabaseClient.storage
        .from(storageBucket)
        .upload(fileName, audioData, {
          contentType: 'audio/wav',
          upsert: true
        });

      if (error) {
        this.logError(`Audio upload failed: ${JSON.stringify(error)}`);
        return false;
      }

      this.log(`✅ Audio chunk ${chunkNumber} uploaded successfully`);
      return true;

    } catch (error) {
      this.logError(`Failed to upload audio chunk ${chunkNumber}: ${error}`);
      return false;
    }
  }

  /**
   * Convert audio frames to WAV format byte array (like AudioCaptureUploader)
   */
  private combineAudioFrames(frames: Float32Array[]): Uint8Array {
    // Calculate total samples
    let totalSamples = 0;
    for (const frame of frames) {
      totalSamples += frame.length;
    }

    // Convert Float32 audio to 16-bit PCM for WAV (like AudioCaptureUploader)
    const pcmData = new Int16Array(totalSamples);
    let offset = 0;

    for (const frame of frames) {
      for (let i = 0; i < frame.length; i++) {
        // Convert Float32 (-1.0 to 1.0) to Int16 (-32768 to 32767)
        const sample = Math.max(-1, Math.min(1, frame[i]));
        pcmData[offset + i] = sample * 32767;
      }
      offset += frame.length;
    }

    // Create WAV header (using the utility's sampleRate)
    const sampleRate = this.microphoneControl ? this.microphoneControl.sampleRate : 44100;
    const wavHeader = this.createWavHeader(totalSamples, sampleRate, 1, 16);

    // Combine header and PCM data
    const wavData = new Uint8Array(wavHeader.length + pcmData.length * 2);
    wavData.set(wavHeader, 0);
    wavData.set(new Uint8Array(pcmData.buffer), wavHeader.length);

    return wavData;
  }

  /**
   * Create WAV file header (same as AudioCaptureUploader)
   */
  private createWavHeader(numSamples: number, sampleRate: number, channels: number, bitsPerSample: number): Uint8Array {
    const byteRate = sampleRate * channels * (bitsPerSample / 8);
    const blockAlign = channels * (bitsPerSample / 8);
    const dataSize = numSamples * channels * (bitsPerSample / 8);
    const fileSize = 36 + dataSize;

    const header = new ArrayBuffer(44);
    const view = new DataView(header);

    // RIFF chunk descriptor
    view.setUint32(0, 0x52494646, false); // "RIFF"
    view.setUint32(4, fileSize, true);    // File size
    view.setUint32(8, 0x57415645, false); // "WAVE"

    // fmt sub-chunk
    view.setUint32(12, 0x666d7420, false); // "fmt "
    view.setUint32(16, 16, true);          // Sub-chunk size
    view.setUint16(20, 1, true);           // Audio format (1 = PCM)
    view.setUint16(22, channels, true);    // Number of channels
    view.setUint32(24, sampleRate, true);  // Sample rate
    view.setUint32(28, byteRate, true);    // Byte rate
    view.setUint16(32, blockAlign, true);  // Block align
    view.setUint16(34, bitsPerSample, true); // Bits per sample

    // data sub-chunk
    view.setUint32(36, 0x64617461, false); // "data"
    view.setUint32(40, dataSize, true);    // Data size

    return new Uint8Array(header);
  }

  private log(message: string) {
    if (this.enableDebugLogs) {
      print(`[AudioCaptureUtility] ${message}`);
    }
  }

  private logError(message: string) {
    print(`[AudioCaptureUtility] ERROR: ${message}`);
  }
}

/**
 * Shared authentication utility
 */
export class SupabaseAuthUtility {
  private supabaseClient: any;
  private uid: string;
  private isAuthenticated: boolean = false;
  private enableDebugLogs: boolean;

  constructor(enableDebugLogs: boolean = true) {
    this.enableDebugLogs = enableDebugLogs;
  }

  /**
   * Initialize Supabase client and authenticate
   */
  async initializeAndAuthenticate(snapCloudRequirements: SnapCloudRequirements): Promise<boolean> {
    if (!snapCloudRequirements || !snapCloudRequirements.isConfigured()) {
      this.logError("SnapCloudRequirements not configured");
      return false;
    }

    const supabaseProject = snapCloudRequirements.getSupabaseProject();
    this.log(`Supabase URL: ${supabaseProject.url}`);

    // Create Supabase client
    this.supabaseClient = createClient(
      supabaseProject.url,
      supabaseProject.publicToken
    );

    this.log("Supabase client created");

    if (this.supabaseClient) {
      return await this.signInUser();
    }

    return false;
  }

  /**
   * Sign in user using Snap Cloud authentication
   */
  private async signInUser(): Promise<boolean> {
    this.log("Attempting Snap Cloud authentication...");

    try {
      const { data, error } = await this.supabaseClient.auth.signInWithIdToken({
        provider: 'snapchat',
        token: '',
      });

      if (error) {
        this.logError("Sign in error: " + JSON.stringify(error));
        this.isAuthenticated = false;
      } else {
        const { user } = data;
        if (user?.id) {
          this.uid = user.id;
          this.isAuthenticated = true;
          this.log(`✅ Authenticated as user: ${this.uid}`);
        } else {
          this.logError("User ID not found in authentication response");
          this.isAuthenticated = false;
        }
      }
    } catch (error) {
      this.logError(`Authentication exception: ${error}`);
      this.isAuthenticated = false;
    }

    return this.isAuthenticated;
  }

  /**
   * Get Supabase client
   */
  getSupabaseClient(): any {
    return this.supabaseClient;
  }

  /**
   * Get user ID
   */
  getUserId(): string {
    return this.uid;
  }

  /**
   * Check if authenticated
   */
  isAuth(): boolean {
    return this.isAuthenticated;
  }

  private log(message: string) {
    if (this.enableDebugLogs) {
      print(`[SupabaseAuthUtility] ${message}`);
    }
  }

  private logError(message: string) {
    print(`[SupabaseAuthUtility] ERROR: ${message}`);
  }
}

/**
 * Session ID generator utility
 */
export class SessionUtility {
  /**
   * Generate unique session ID for synchronization
   */
  static generateSessionId(prefix: string = "session"): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 9);
    return `${prefix}_${timestamp}_${random}`;
  }

  /**
   * Generate metadata for video/audio synchronization
   */
  static createSyncMetadata(sessionId: string, startTime: number) {
    return {
      sessionId: sessionId,
      startTime: startTime,
      timestamp: Date.now(),
      createdBy: 'spectacles_user'
    };
  }
}