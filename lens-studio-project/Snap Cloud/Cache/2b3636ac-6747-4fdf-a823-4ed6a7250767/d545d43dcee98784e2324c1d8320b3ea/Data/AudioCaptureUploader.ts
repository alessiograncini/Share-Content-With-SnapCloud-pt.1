import { RectangleButton } from 'SpectaclesUIKit.lspkg/Scripts/Components/Button/RectangleButton';
import { SnapCloudRequirements } from '../Examples/SnapCloudRequirements';
import { createClient } from 'SupabaseClient.lspkg/supabase-snapcloud';

/**
 * Audio frame data structure for recording
 */
type AudioFrameData = {
  audioFrame: Float32Array;
  audioFrameShape: vec3;
  timestamp: number;
};

/**
 * AudioCaptureUploader - Captures audio from Spectacles microphone and uploads to Supabase storage
 * Handles recording audio chunks for later processing/composition
 *
 * KEY DIFFERENCE from AudioStreamingController:
 * - This UPLOADS for audio files (stores files)
 * - AudioStreamingController STREAMS for live communication (no storage)
 */
@component
export class AudioCaptureUploader extends BaseScriptComponent {

  // Core Modules
  private internetModule: InternetModule = require('LensStudio:InternetModule');

  // Supabase Configuration
  @input
  @hint("Reference to SnapCloudRequirements for centralized Supabase configuration")
  public snapCloudRequirements: SnapCloudRequirements;

  @input
  @hint("Supabase Storage bucket name for audio chunks")
  public storageBucket: string = "specs-bucket";

  @input
  @hint("Realtime channel name for audio streaming")
  public realtimeChannelName: string = "audio-chunks";

  @input
  @hint("Use Supabase Realtime for continuous audio streaming instead of REST API")
  public useRealtimeStreaming: boolean = true;

  // Audio Configuration
  @input
  @hint("Microphone audio track asset for recording")
  public microphoneAsset: AudioTrackAsset;

  @input
  @hint("Audio sample rate (Hz)")
  @widget(new SliderWidget(8000, 48000, 1000))
  public sampleRate: number = 44100;

  @input
  @hint("Audio chunk size in milliseconds")
  @widget(new SliderWidget(50, 1000, 50))
  public chunkDurationMs: number = 100;

  // UI Components
  @input
  @hint("Button to start/stop audio recording")
  public recordButton: RectangleButton;

  @input
  @hint("Text component to display status")
  @allowUndefined
  public statusText: Text;

  @input
  @hint("Text component to display button state (Start/Stop)")
  @allowUndefined
  public buttonText: Text;

  // Debug Configuration
  @input
  @hint("Enable detailed debug logging")
  public enableDebugLogs: boolean = true;

  @input
  @hint("Test with single audio chunk capture before continuous")
  public testSingleChunk: boolean = false;

  // Private State
  private isRecording: boolean = false;
  private sessionId: string = "";
  private chunkCount: number = 0;
  private recordingStartTime: number = 0;

  // Audio Components
  private microphoneControl: MicrophoneAudioProvider;
  private recordAudioUpdateEvent: UpdateEvent;
  private recordedAudioFrames: AudioFrameData[] = [];
  private numberOfSamples: number = 0;
  private recordingDuration: number = 0;

  // Supabase Realtime streaming
  private realtimeChannel: RealtimeChannel;
  private isRealtimeConnected: boolean = false;

  // Authentication tracking
  private supabaseClient: any;
  private uid: string;
  private isAuthenticated: boolean = false;

  onAwake() {
    this.log("AudioCaptureUploader initializing...");

    // Validate requirements
    if (!this.snapCloudRequirements) {
      this.logError("SnapCloudRequirements not configured! Please assign in Inspector.");
      return;
    }

    if (!this.microphoneAsset) {
      this.logError("MicrophoneAsset not configured! Please assign an AudioTrackAsset in Inspector.");
      return;
    }

    // Setup button handler
    if (this.recordButton) {
      this.recordButton.onTriggerUp.add(() => {
        this.onRecordButtonPressed();
      });
    }

    // Initialize on start
    this.createEvent("OnStartEvent").bind(() => {
      this.initializeSupabaseAuthentication();
    });

    // Cleanup on destroy
    this.createEvent("OnDestroyEvent").bind(() => {
      this.cleanup();
    });

    this.updateStatus("Ready to record");
    this.updateButtonText();
  }

  /**
   * Initialize Supabase authentication
   */
  private async initializeSupabaseAuthentication() {
    this.log("=== AUDIO AUTHENTICATION START ===");

    if (!this.snapCloudRequirements || !this.snapCloudRequirements.isConfigured()) {
      this.logError("SnapCloudRequirements not configured");
      return;
    }

    const supabaseProject = this.snapCloudRequirements.getSupabaseProject();
    this.log(`Supabase URL: ${supabaseProject.url}`);

    // Create Supabase client
    const options = {
      realtime: {
        heartbeatIntervalMs: 2500,
      },
    };

    this.supabaseClient = createClient(
      supabaseProject.url,
      supabaseProject.publicToken,
      options
    );

    this.log("Supabase client created");

    if (this.supabaseClient) {
      await this.signInUser();
    }

    // Initialize audio after authentication
    this.initializeAudio();

    // Initialize Supabase Realtime if enabled
    if (this.useRealtimeStreaming) {
      this.initializeRealtimeChannel();
    }
  }

  /**
   * Sign in user using Snap Cloud authentication
   */
  private async signInUser() {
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

    this.log("=== AUDIO AUTHENTICATION END ===");
  }

  /**
   * Initialize Supabase Realtime channel for audio streaming
   */
  private async initializeRealtimeChannel() {
    try {
      this.log("Initializing Supabase Audio Realtime channel...");
      this.log(`Channel name: ${this.realtimeChannelName}`);

      if (!this.supabaseClient) {
        this.logError("Supabase client not initialized");
        return;
      }

      // Create realtime channel
      this.realtimeChannel = this.supabaseClient.channel(this.realtimeChannelName, {
        config: {
          broadcast: { self: false } // Don't receive own broadcasts
        }
      });

      // Listen for acknowledgments and control messages
      this.realtimeChannel
        .on("broadcast", { event: "audio-ack" }, (msg) => {
          this.log(`Audio chunk ${msg.payload.chunkNumber} acknowledged by server`);
        })
        .on("broadcast", { event: "audio-control" }, (msg) => {
          this.log(`Audio control: ${msg.payload.action}`);
          this.handleAudioControl(msg.payload);
        });

      // Subscribe to channel
      this.realtimeChannel.subscribe(async (status) => {
        this.log(`Audio Realtime channel status: ${status}`);

        if (status === "SUBSCRIBED") {
          this.log("✅ Supabase Audio Realtime connected successfully!");
          this.isRealtimeConnected = true;
          this.updateStatus("Audio Realtime connected");

          // Send initial session info
          this.sendRealtimeMessage({
            event: "audio-session-init",
            payload: {
              sessionId: this.sessionId || 'audio_preview',
              userId: this.uid || 'spectacles_user',
              sampleRate: this.sampleRate,
              chunkDurationMs: this.chunkDurationMs,
              timestamp: Date.now()
            }
          });
        } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          this.log("Audio Realtime channel closed or error occurred");
          this.isRealtimeConnected = false;
          this.updateStatus("Audio Realtime disconnected");
        }
      });

    } catch (error) {
      this.logError(`Failed to initialize Audio Realtime channel: ${error}`);
      this.updateStatus("Audio Realtime initialization failed");
    }
  }

  /**
   * Send message via Supabase Realtime
   */
  private sendRealtimeMessage(message: { event: string, payload: any }) {
    if (this.realtimeChannel && this.isRealtimeConnected) {
      try {
        this.realtimeChannel.send({
          type: "broadcast",
          event: message.event,
          payload: message.payload
        });
      } catch (error) {
        this.logError(`Failed to send Audio Realtime message: ${error}`);
      }
    }
  }

  /**
   * Handle audio control messages
   */
  private handleAudioControl(payload: any) {
    switch (payload.action) {
      case 'pause':
        this.log("Audio recording paused by server");
        break;
      case 'resume':
        this.log("Audio recording resumed by server");
        break;
      case 'stop':
        this.log("Audio recording stopped by server");
        this.stopRecording();
        break;
      default:
        this.log(`Unknown audio control action: ${payload.action}`);
    }
  }

  /**
   * Initialize audio recording components
   */
  private initializeAudio() {
    try {
      this.log("Initializing audio recording...");

      // Initialize microphone control and set sample rate
      this.microphoneControl = this.microphoneAsset.control as MicrophoneAudioProvider;
      this.microphoneControl.sampleRate = this.sampleRate;

      // Create audio update event for recording
      this.recordAudioUpdateEvent = this.createEvent("UpdateEvent");
      this.recordAudioUpdateEvent.bind(() => {
        this.onRecordAudio();
      });
      this.recordAudioUpdateEvent.enabled = false;

      this.log("Audio recording initialized successfully");
      this.updateStatus("Audio ready - tap to record");

    } catch (error) {
      this.logError(`Failed to initialize audio: ${error}`);
      this.updateStatus("Audio initialization failed");
    }
  }

  /**
   * Handle record button press - toggle recording
   */
  private onRecordButtonPressed() {
    if (this.isRecording) {
      this.stopRecording();
    } else {
      if (this.testSingleChunk) {
        this.captureAudioChunk();
      } else {
        this.startRecording();
      }
    }
    this.updateButtonText();
  }

  /**
   * Capture a single audio chunk for testing
   */
  private async captureAudioChunk() {
    this.log("Capturing single audio chunk...");
    this.updateStatus("Capturing audio chunk...");

    try {
      // Generate session ID for this capture
      this.sessionId = this.generateSessionId();

      // Record audio for chunk duration
      this.microphoneControl.start();
      this.recordAudioUpdateEvent.enabled = true;

      // Stop after chunk duration using DelayedCallbackEvent
      const stopTimer = this.createEvent("DelayedCallbackEvent");
      stopTimer.bind(() => {
        this.microphoneControl.stop();
        this.recordAudioUpdateEvent.enabled = false;
        this.finalizeSingleChunk();
      });
      stopTimer.reset(this.chunkDurationMs / 1000); // Convert ms to seconds

    } catch (error) {
      this.logError(`Single audio chunk capture failed: ${error}`);
      this.updateStatus("Capture failed");
    }
  }

  /**
   * Finalize single chunk capture and upload
   */
  private async finalizeSingleChunk() {
    if (this.recordedAudioFrames.length === 0) {
      this.logError("No audio frames recorded");
      this.updateStatus("No audio captured");
      return;
    }

    this.log(`Captured ${this.recordedAudioFrames.length} audio frames`);

    // Convert audio frames to uploadable data
    const audioData = this.audioFramesToByteArray(this.recordedAudioFrames);

    // Upload audio chunk
    const uploadSuccess = await this.uploadAudioChunk(
      this.sessionId,
      0,
      audioData,
      Date.now()
    );

    if (uploadSuccess) {
      this.log("Audio chunk uploaded successfully!");
      this.updateStatus("Audio chunk uploaded!");
    } else {
      this.logError("Failed to upload audio chunk");
      this.updateStatus("Upload failed");
    }

    // Clean up
    this.recordedAudioFrames = [];
    this.numberOfSamples = 0;
  }

  /**
   * Start continuous audio recording
   */
  private startRecording() {
    if (!this.microphoneControl) {
      this.logError("Audio not initialized");
      return;
    }

    this.log("Starting continuous audio recording...");
    this.isRecording = true;
    this.sessionId = this.generateSessionId();
    this.chunkCount = 0;
    this.recordingStartTime = Date.now();
    this.recordedAudioFrames = [];
    this.numberOfSamples = 0;

    this.updateStatus("Recording audio...");
    this.updateButtonText();

    // Start microphone and audio processing
    this.microphoneControl.start();
    this.recordAudioUpdateEvent.enabled = true;

    this.log("Audio recording started");
  }

  /**
   * Stop audio recording
   */
  private async stopRecording() {
    if (!this.isRecording) return;

    this.log("Stopping audio recording...");
    this.isRecording = false;

    // Stop microphone recording
    this.microphoneControl.stop();
    this.recordAudioUpdateEvent.enabled = false;

    // Process final audio chunk
    await this.processFinalAudioChunk();

    const duration = (Date.now() - this.recordingStartTime) / 1000;
    this.log(`Audio recording complete: ${this.chunkCount} chunks in ${duration.toFixed(1)}s`);
    this.updateStatus(`Audio complete: ${this.chunkCount} chunks recorded`);
    this.updateButtonText();
  }

  /**
   * Record audio frame (called every update when recording)
   */
  private onRecordAudio() {
    if (!this.isRecording || !this.microphoneControl) return;

    let frameSize: number = this.microphoneControl.maxFrameSize;
    let audioFrame = new Float32Array(frameSize);

    // Get audio frame shape
    const audioFrameShape = this.microphoneControl.getAudioFrame(audioFrame);

    // If no audio data, return early
    if (audioFrameShape.x === 0) {
      return;
    }

    // Reduce the subarray size to the actual data
    audioFrame = audioFrame.subarray(0, audioFrameShape.x);

    // Update samples and duration
    this.numberOfSamples += audioFrameShape.x;
    this.recordingDuration = this.numberOfSamples / this.sampleRate;

    // Store the recorded audio frame with timestamp
    this.recordedAudioFrames.push({
      audioFrame: audioFrame,
      audioFrameShape: audioFrameShape,
      timestamp: Date.now()
    });

    // Process chunk when we have enough audio data
    const chunkSamples = (this.chunkDurationMs / 1000) * this.sampleRate;
    if (this.numberOfSamples >= chunkSamples) {
      this.processAudioChunk();
    }
  }

  /**
   * Process and upload a chunk of audio data
   */
  private async processAudioChunk() {
    if (this.recordedAudioFrames.length === 0) return;

    this.chunkCount++;

    try {
      // Convert audio frames to byte array
      const audioData = this.audioFramesToByteArray(this.recordedAudioFrames);

      // Upload audio chunk
      await this.uploadAudioChunk(
        this.sessionId,
        this.chunkCount,
        audioData,
        this.recordedAudioFrames[0].timestamp
      );

      // Update status
      const duration = Math.floor((Date.now() - this.recordingStartTime) / 1000);
      this.updateStatus(`Recording: ${this.chunkCount} chunks (${duration}s)`);

      // Clear processed frames
      this.recordedAudioFrames = [];
      this.numberOfSamples = 0;

    } catch (error) {
      this.logError(`Failed to process audio chunk ${this.chunkCount}: ${error}`);
    }
  }

  /**
   * Process final audio chunk when stopping
   */
  private async processFinalAudioChunk() {
    if (this.recordedAudioFrames.length > 0) {
      await this.processAudioChunk();
    }
  }

  /**
   * Convert audio frames to byte array
   */
  private audioFramesToByteArray(frames: AudioFrameData[]): Uint8Array {
    // Calculate total samples
    let totalSamples = 0;
    for (const frame of frames) {
      totalSamples += frame.audioFrame.length;
    }

    // Create output array (Float32 = 4 bytes per sample)
    const byteArray = new Uint8Array(totalSamples * 4);
    const floatView = new Float32Array(byteArray.buffer);

    // Copy all audio samples
    let offset = 0;
    for (const frame of frames) {
      for (let i = 0; i < frame.audioFrame.length; i++) {
        floatView[offset + i] = frame.audioFrame[i];
      }
      offset += frame.audioFrame.length;
    }

    return byteArray;
  }

  /**
   * Upload audio chunk using WebSocket or REST API
   */
  private async uploadAudioChunk(
    sessionId: string,
    chunkNumber: number,
    data: Uint8Array,
    timestamp: number
  ): Promise<boolean> {
    if (this.useRealtimeStreaming && this.isRealtimeConnected) {
      return this.uploadAudioViaRealtime(sessionId, chunkNumber, data, timestamp);
    } else {
      return this.uploadAudioToSupabase(sessionId, chunkNumber, data, timestamp);
    }
  }

  /**
   * Upload audio chunk via Supabase Realtime
   */
  private async uploadAudioViaRealtime(
    sessionId: string,
    chunkNumber: number,
    data: Uint8Array,
    timestamp: number
  ): Promise<boolean> {
    try {
      this.log(`Streaming audio chunk ${chunkNumber} via Supabase Realtime...`);

      // Convert binary audio data to Base64 for transmission via Realtime
      const base64Data = this.uint8ArrayToBase64(data);

      // Send audio chunk data via Realtime broadcast
      this.sendRealtimeMessage({
        event: "audio-chunk",
        payload: {
          sessionId: sessionId,
          chunkNumber: chunkNumber,
          timestamp: timestamp,
          dataSize: data.length,
          sampleRate: this.sampleRate,
          format: 'float32',
          audioData: base64Data
        }
      });

      this.log(`✅ Audio chunk ${chunkNumber} streamed via Realtime (${data.length} bytes)`);
      return true;

    } catch (error) {
      this.logError(`Failed to stream audio chunk ${chunkNumber} via Realtime: ${error}`);
      return false;
    }
  }

  /**
   * Convert Uint8Array to Base64 for Realtime transmission
   */
  private uint8ArrayToBase64(uint8Array: Uint8Array): string {
    let binary = '';
    const len = uint8Array.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(uint8Array[i]);
    }

    // Simple base64 encoding
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let result = '';
    let i = 0;

    while (i < binary.length) {
      const a = binary.charCodeAt(i++);
      const b = i < binary.length ? binary.charCodeAt(i++) : 0;
      const c = i < binary.length ? binary.charCodeAt(i++) : 0;

      const bitmap = (a << 16) | (b << 8) | c;

      result += chars.charAt((bitmap >> 18) & 63);
      result += chars.charAt((bitmap >> 12) & 63);
      result += i - 2 < binary.length ? chars.charAt((bitmap >> 6) & 63) : '=';
      result += i - 1 < binary.length ? chars.charAt(bitmap & 63) : '=';
    }

    return result;
  }

  /**
   * Upload audio chunk to Supabase storage - fallback method
   */
  private async uploadAudioToSupabase(
    sessionId: string,
    chunkNumber: number,
    data: Uint8Array,
    timestamp: number
  ): Promise<boolean> {
    try {
      this.log(`Uploading audio chunk ${chunkNumber} to Supabase...`);

      if (!this.supabaseClient || !this.isAuthenticated) {
        this.logError("Supabase client not initialized or not authenticated");
        return false;
      }

      const fileName = `${sessionId}/audio/chunk_${String(chunkNumber).padStart(5, '0')}.raw`;

      const { data: uploadData, error } = await this.supabaseClient.storage
        .from(this.storageBucket)
        .upload(fileName, data, {
          contentType: 'audio/raw',
          upsert: true
        });

      if (error) {
        this.logError(`❌ Audio upload failed: ${JSON.stringify(error)}`);
        return false;
      } else {
        this.log(`✅ Audio chunk ${chunkNumber} uploaded successfully!`);
        return true;
      }

    } catch (error) {
      this.logError(`Failed to upload audio chunk ${chunkNumber}: ${error}`);
      return false;
    }
  }

  /**
   * Generate unique session ID
   */
  private generateSessionId(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 9);
    return `audio_session_${timestamp}_${random}`;
  }

  /**
   * Update status text
   */
  private updateStatus(message: string) {
    if (this.statusText) {
      this.statusText.text = message;
    }
    this.log(`Status: ${message}`);
  }

  /**
   * Update button text based on recording state
   */
  private updateButtonText() {
    if (this.buttonText) {
      if (this.isRecording) {
        this.buttonText.text = "Stop Recording Audio";
      } else {
        this.buttonText.text = "Start Recording Audio";
      }
    }
  }

  /**
   * Cleanup resources
   */
  private cleanup() {
    // Stop recording if active
    if (this.isRecording) {
      this.microphoneControl.stop();
      this.recordAudioUpdateEvent.enabled = false;
    }

    // Close Realtime connection
    if (this.realtimeChannel && this.isRealtimeConnected) {
      this.log("Closing Audio Realtime connection...");
      this.supabaseClient.removeChannel(this.realtimeChannel);
      this.isRealtimeConnected = false;
    }

    this.recordedAudioFrames = [];
  }

  /**
   * Logging helpers
   */
  private log(message: string) {
    if (this.enableDebugLogs) {
      print(`[AudioCaptureUploader] ${message}`);
    }
  }

  private logError(message: string) {
    print(`[AudioCaptureUploader] ERROR: ${message}`);
  }
}