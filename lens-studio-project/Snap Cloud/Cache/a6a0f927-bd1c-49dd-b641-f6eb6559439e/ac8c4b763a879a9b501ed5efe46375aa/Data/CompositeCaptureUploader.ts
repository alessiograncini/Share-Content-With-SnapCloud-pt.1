import { RectangleButton } from 'SpectaclesUIKit.lspkg/Scripts/Components/Button/RectangleButton';
import { SnapCloudRequirements } from './SnapCloudRequirements';
import {
  VideoCaptureUtility,
  AudioCaptureUtility,
  SupabaseAuthUtility,
  SessionUtility
} from './CaptureUtilities';

/**
 * CompositeCaptureUploader - Synchronized video frame and audio capture for upload
 *
 * COMPOSITE CAPTURE: Records both video frames and audio chunks simultaneously
 * with synchronized session IDs and timestamps for later stitching in Supabase.
 *
 * KEY FEATURES:
 * - Shared session ID for video frames and audio chunks
 * - Synchronized timestamps for proper alignment
 * - Sequential upload processing to avoid server overload
 * - Creates metadata file for stitching relationship
 */
@component
export class CompositeCaptureUploader extends BaseScriptComponent {

  // Core Modules
  private internetModule: InternetModule = require('LensStudio:InternetModule');

  // Supabase Configuration
  @input
  @hint("Reference to SnapCloudRequirements for centralized Supabase configuration")
  public snapCloudRequirements: SnapCloudRequirements;

  @input
  @hint("Supabase Storage bucket name for composite uploads")
  public storageBucket: string = "specs-bucket";

  @input
  @hint("Storage folder for video frames")
  public videoStorageFolder: string = "composite-video";

  @input
  @hint("Storage folder for audio chunks")
  public audioStorageFolder: string = "composite-audio";

  @input
  @hint("Storage folder for final stitched video")
  public stitchedOutputFolder: string = "composite-stitched";

  // Video Configuration
  @input
  @hint("Video frame quality (1-100, higher = better quality)")
  @widget(new SliderWidget(1, 100, 1))
  public frameQuality: number = 70;

  @input
  @hint("Frames per second for video capture")
  @widget(new SliderWidget(1, 30, 1))
  public frameRate: number = 30;

  @input
  @hint("Maximum recording duration in seconds")
  @widget(new SliderWidget(5, 120, 5))
  public maxRecordingDuration: number = 30;

  // Composite Texture Configuration
  @input
  @hint("Use composite texture instead of camera capture for frames")
  public useCompositeTexture: boolean = false;

  @input
  @hint("Pre-composed texture (with AR content) - used when useCompositeTexture is enabled")
  @allowUndefined
  public compositeTexture: Texture;

  // Audio Configuration
  @input
  @hint("Microphone audio track asset for recording")
  public microphoneAsset: AudioTrackAsset;

  @input
  @hint("Audio sample rate (Hz) - Spectacles native rate is 16000 Hz")
  @widget(new SliderWidget(8000, 48000, 1000))
  public sampleRate: number = 16000;

  @input
  @hint("Audio chunk size in milliseconds")
  @widget(new SliderWidget(50, 1000, 50))
  public chunkDurationMs: number = 100;

  // UI Components
  @input
  @hint("Button to start/stop composite recording")
  public recordButton: RectangleButton;

  @input
  @hint("Text component to display recording status")
  @allowUndefined
  public statusText: Text;

  @input
  @hint("Text component to display button state")
  @allowUndefined
  public buttonText: Text;

  @input
  @hint("Image component to show camera preview")
  @allowUndefined
  public previewImage: Image;

  // Debug Configuration
  @input
  @hint("Enable detailed debug logging")
  public enableDebugLogs: boolean = true;

  // Private State
  private isRecording: boolean = false;
  private sessionId: string = "";
  private recordingStartTime: number = 0;

  // Frame capture state
  private frameCount: number = 0;
  private lastFrameTime: number = 0;
  private frameUploadQueue: Array<{frameNumber: number, frameData: string, timestamp: number}> = [];

  // Audio capture state
  private chunkCount: number = 0;
  private audioUpdateEvent: UpdateEvent;

  // Utilities
  private videoCapture: VideoCaptureUtility;
  private audioCapture: AudioCaptureUtility;
  private supabaseAuth: SupabaseAuthUtility;

  // Timing and synchronization
  private frameInterval: number;
  private recordingTimer: any;
  private frameTimerEvent: any;

  onAwake() {
    this.log("CompositeCaptureUploader initializing...");

    // Initialize utilities
    this.videoCapture = new VideoCaptureUtility(this.enableDebugLogs);
    this.audioCapture = new AudioCaptureUtility(this.enableDebugLogs);
    this.supabaseAuth = new SupabaseAuthUtility(this.enableDebugLogs);

    // Calculate frame interval
    this.frameInterval = 1000 / this.frameRate; // ms per frame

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
    this.log(`Record button assigned: ${this.recordButton ? "YES" : "NO"}`);
    if (this.recordButton) {
      this.log(`Record button has onTriggerUp: ${this.recordButton.onTriggerUp ? "YES" : "NO"}`);
      if (this.recordButton.onTriggerUp) {
        this.recordButton.onTriggerUp.add(() => {
          this.log("🔴 RECORD BUTTON CLICKED!");
          this.onRecordButtonPressed();
        });
        this.log("✅ Button handler registered successfully");
      } else {
        this.logError("Record button doesn't have onTriggerUp - wrong component type?");
      }
    } else {
      this.logError("Record button NOT assigned in Inspector!");
    }

    // Initialize on start
    this.createEvent("OnStartEvent").bind(() => {
      this.initializeCompositeCapture();
    });

    // Cleanup on destroy
    this.createEvent("OnDestroyEvent").bind(() => {
      this.cleanup();
    });

    this.updateStatus("Ready for composite recording");
    this.updateButtonText();
  }

  /**
   * Initialize composite capture system
   */
  private async initializeCompositeCapture() {
    this.log("=== COMPOSITE CAPTURE INITIALIZATION START ===");

    // Initialize Supabase authentication
    const authSuccess = await this.supabaseAuth.initializeAndAuthenticate(this.snapCloudRequirements);
    if (!authSuccess) {
      this.updateStatus("Authentication failed");
      return;
    }

    // Initialize video capture
    const videoSuccess = this.videoCapture.initializeCamera();
    if (!videoSuccess) {
      this.updateStatus("Video initialization failed");
      return;
    }

    // Show preview (composite or camera)
    if (this.previewImage) {
      if (this.useCompositeTexture && this.compositeTexture) {
        this.previewImage.mainPass.baseTex = this.compositeTexture;
        this.log("Preview: showing composite texture (AR content included)");
      } else {
        const cameraTexture = this.videoCapture.getCameraTexture();
        if (cameraTexture) {
          this.previewImage.mainPass.baseTex = cameraTexture;
          this.log("Preview: showing camera texture");
        }
      }
    }

    // Initialize audio capture
    const audioSuccess = this.audioCapture.initializeAudio(this.microphoneAsset, this.sampleRate);
    if (!audioSuccess) {
      this.updateStatus("Audio initialization failed");
      return;
    }

    // Create audio update event
    this.audioUpdateEvent = this.createEvent("UpdateEvent");
    this.audioUpdateEvent.bind(() => {
      this.processAudio();
    });
    this.audioUpdateEvent.enabled = false;

    this.updateStatus("Composite recording ready");
    this.log("=== COMPOSITE CAPTURE INITIALIZATION COMPLETE ===");
  }

  /**
   * Handle record button press
   */
  private onRecordButtonPressed() {
    this.log("🎬 onRecordButtonPressed() called - Current state: " + (this.isRecording ? "RECORDING" : "IDLE"));
    if (this.isRecording) {
      this.stopRecording();
    } else {
      this.startRecording();
    }
    this.updateButtonText();
  }

  /**
   * Start synchronized video and audio recording
   */
  private async startRecording() {
    if (!this.supabaseAuth.isAuth()) {
      this.logError("Not authenticated - cannot start recording");
      this.updateStatus("Authentication required");
      return;
    }

    this.log("Starting composite recording...");
    this.isRecording = true;
    this.sessionId = SessionUtility.generateSessionId("composite");
    this.recordingStartTime = Date.now();
    this.frameCount = 0;
    this.chunkCount = 0;
    this.lastFrameTime = 0;
    this.frameUploadQueue = [];

    this.updateStatus("Recording video + audio...");
    this.updateButtonText();

    // Start audio recording
    this.audioCapture.startRecording();
    this.audioUpdateEvent.enabled = true;

    // Start frame capture timer
    this.frameTimerEvent = this.createEvent("DelayedCallbackEvent");
    this.frameTimerEvent.bind(() => {
      this.captureVideoFrame();

      if (this.isRecording) {
        this.frameTimerEvent.reset(this.frameInterval / 1000); // Convert ms to seconds
      }
    });
    this.frameTimerEvent.reset(this.frameInterval / 1000);

    // Set maximum recording duration timer
    this.recordingTimer = this.createEvent("DelayedCallbackEvent");
    this.recordingTimer.bind(() => {
      this.log(`Maximum recording duration (${this.maxRecordingDuration}s) reached`);
      this.stopRecording();
    });
    this.recordingTimer.reset(this.maxRecordingDuration);

    // Create session metadata for stitching
    await this.createSessionMetadata();

    this.log("Composite recording started successfully");
  }

  /**
   * Capture video frame with timestamp
   */
  private async captureVideoFrame() {
    if (!this.isRecording) return;

    try {
      const timestamp = Date.now();
      
      // Capture from composite texture if enabled, otherwise use camera
      let frameData: string;
      if (this.useCompositeTexture && this.compositeTexture) {
        frameData = await this.captureCompositeFrame(this.compositeTexture);
      } else {
        frameData = await this.videoCapture.captureFrame(this.frameQuality);
      }

      this.frameCount++;

      // Add to upload queue for sequential processing
      this.frameUploadQueue.push({
        frameNumber: this.frameCount,
        frameData: frameData,
        timestamp: timestamp
      });

      // Process upload queue
      this.processFrameUploadQueue();

    } catch (error) {
      this.logError(`Failed to capture frame ${this.frameCount + 1}: ${error}`);
    }
  }

  /**
   * Process audio during recording
   */
  private processAudio() {
    if (!this.isRecording) return;

    const audioFrame = this.audioCapture.processAudioFrame();
    if (!audioFrame) return;

    // Check if we have enough samples for a chunk
    if (this.audioCapture.hasEnoughSamplesForChunk(this.chunkDurationMs, this.sampleRate)) {
      this.processAudioChunk();
    }
  }

  /**
   * Process and upload audio chunk
   */
  private async processAudioChunk() {
    try {
      this.chunkCount++;
      const timestamp = Date.now();
      const rawAudioData = this.audioCapture.getAndClearAudioBuffer();

      // Convert raw Float32 data to WAV format (like AudioCaptureUploader)
      const wavAudioData = this.convertRawToWav(rawAudioData);

      // Upload WAV audio chunk
      const success = await this.uploadAudioChunk(
        this.sessionId,
        this.chunkCount,
        wavAudioData
      );

      if (success) {
        this.log(`Audio chunk ${this.chunkCount} uploaded successfully`);
      }

    } catch (error) {
      this.logError(`Failed to process audio chunk ${this.chunkCount}: ${error}`);
    }
  }

  /**
   * Process frame upload queue sequentially
   */
  private async processFrameUploadQueue() {
    if (this.frameUploadQueue.length === 0) return;

    const frameData = this.frameUploadQueue.shift();
    if (!frameData) return;

    try {
      const success = await this.videoCapture.uploadFrameToStorage(
        this.supabaseAuth.getSupabaseClient(),
        this.storageBucket,
        this.sessionId,
        frameData.frameNumber,
        frameData.frameData,
        frameData.timestamp,
        this.videoStorageFolder
      );

      if (success) {
        this.log(`Frame ${frameData.frameNumber} uploaded successfully`);
      }

    } catch (error) {
      this.logError(`Failed to upload frame ${frameData.frameNumber}: ${error}`);
    }
  }

  /**
   * Create session metadata for stitching
   */
  private async createSessionMetadata() {
    try {
      const metadata = {
        sessionId: this.sessionId,
        type: "composite-capture",
        startTime: this.recordingStartTime,
        userId: this.supabaseAuth.getUserId(),
        videoConfig: {
          frameRate: this.frameRate,
          quality: this.frameQuality,
          storageFolder: this.videoStorageFolder
        },
        audioConfig: {
          sampleRate: this.sampleRate,
          chunkDurationMs: this.chunkDurationMs,
          storageFolder: this.audioStorageFolder
        },
        synchronization: {
          startTimestamp: this.recordingStartTime,
          sessionId: this.sessionId
        },
        createdAt: new Date().toISOString()
      };

      const fileName = `metadata/${this.sessionId}/session_info.json`;
      const metadataBlob = new TextEncoder().encode(JSON.stringify(metadata, null, 2));

      await this.supabaseAuth.getSupabaseClient().storage
        .from(this.storageBucket)
        .upload(fileName, metadataBlob, {
          contentType: 'application/json',
          upsert: true
        });

      this.log("Session metadata created for stitching");

    } catch (error) {
      this.logError(`Failed to create session metadata: ${error}`);
    }
  }

  /**
   * Stop composite recording
   */
  private async stopRecording() {
    if (!this.isRecording) return;

    this.log("Stopping composite recording...");
    this.isRecording = false;

    // Stop audio recording
    this.audioCapture.stopRecording();
    this.audioUpdateEvent.enabled = false;

    // Process any remaining audio
    const remainingAudio = this.audioCapture.getAndClearAudioBuffer();
    if (remainingAudio.length > 0) {
      this.chunkCount++;
      const wavAudioData = this.convertRawToWav(remainingAudio);
      await this.uploadAudioChunk(
        this.sessionId,
        this.chunkCount,
        wavAudioData
      );
    }

    // Stop timers
    if (this.frameTimerEvent) {
      this.frameTimerEvent = null;
    }
    if (this.recordingTimer) {
      this.recordingTimer = null;
    }

    // Process remaining frames in queue
    while (this.frameUploadQueue.length > 0) {
      await this.processFrameUploadQueue();
      // Small delay between uploads using DelayedCallbackEvent
      await this.delay(0.05); // 50ms delay
    }

    // Wait a bit longer to ensure all HTTP uploads complete
    this.log("Waiting for all uploads to complete...");
    await this.delay(2); // 2 second delay to ensure all async uploads finish

    // Update final metadata
    await this.updateFinalMetadata();

    // Wait for metadata upload to complete
    await this.delay(1); // 1 second delay

    // Trigger video stitching
    await this.triggerStitching();

    const duration = (Date.now() - this.recordingStartTime) / 1000;
    this.log(`Composite recording complete: ${this.frameCount} frames, ${this.chunkCount} audio chunks in ${duration.toFixed(1)}s`);
    this.updateStatus(`Stitching video in progress...`);
    this.updateButtonText();
  }

  /**
   * Update final metadata with recording statistics
   */
  private async updateFinalMetadata() {
    try {
      const finalMetadata = {
        sessionId: this.sessionId,
        status: "complete",
        recordingStats: {
          totalFrames: this.frameCount,
          totalAudioChunks: this.chunkCount,
          duration: Date.now() - this.recordingStartTime,
          endTime: Date.now()
        },
        stitchingInfo: {
          videoPath: `${this.videoStorageFolder}/${this.sessionId}/`,
          audioPath: `${this.audioStorageFolder}/${this.sessionId}/`,
          syncTimestamp: this.recordingStartTime,
          frameRate: this.frameRate,
          sampleRate: this.sampleRate
        }
      };

      const fileName = `metadata/${this.sessionId}/final_stats.json`;
      const metadataBlob = new TextEncoder().encode(JSON.stringify(finalMetadata, null, 2));

      await this.supabaseAuth.getSupabaseClient().storage
        .from(this.storageBucket)
        .upload(fileName, metadataBlob, {
          contentType: 'application/json',
          upsert: true
        });

      this.log("Final metadata updated for stitching");

    } catch (error) {
      this.logError(`Failed to update final metadata: ${error}`);
    }
  }

  /**
   * Trigger video stitching after upload completes
   */
  private async triggerStitching() {
    try {
      this.log("🎬 Triggering video stitching...");
      
      const supabaseProject = this.snapCloudRequirements.getSupabaseProject();
      
      // Use the REST API URL with /functions/v1/ path
      const functionUrl = `${supabaseProject.url}/functions/v1/trigger-composite-stitch`;
      
      this.log(`Calling Edge Function: ${functionUrl}`);
      
      const requestOptions = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseProject.publicToken,
          'Authorization': `Bearer ${supabaseProject.publicToken}`,
        },
        body: JSON.stringify({
          sessionId: this.sessionId,
          bucket: this.storageBucket,
          frameRate: this.frameRate,
          sampleRate: this.sampleRate,
          videoStorageFolder: this.videoStorageFolder,
          audioStorageFolder: this.audioStorageFolder,
          stitchedOutputFolder: this.stitchedOutputFolder,
        }),
      };
      
      const response = await this.internetModule.fetch(functionUrl, requestOptions);
      
      const result = await response.json();
      this.log(`Stitching response: ${JSON.stringify(result)}`);
      
      if (result.success) {
        this.log('✅ Stitching job started successfully!');
        this.updateStatus('Video stitching in progress...');
      } else {
        this.logError(`❌ Stitching failed: ${JSON.stringify(result)}`);
        this.updateStatus('Stitching failed - check logs');
      }
    } catch (error) {
      this.logError(`Stitching trigger error: ${error}`);
      this.updateStatus('Error triggering stitching');
    }
  }

  /**
   * Capture frame from composite texture
   */
  private async captureCompositeFrame(texture: Texture): Promise<string> {
    return new Promise((resolve, reject) => {
      try {
        const compressionQuality = this.frameQuality > 70 ?
          CompressionQuality.HighQuality :
          CompressionQuality.IntermediateQuality;

        Base64.encodeTextureAsync(
          texture,
          (encodedString: string) => {
            resolve(encodedString);
          },
          () => {
            reject(new Error("Base64 encoding failed"));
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
   * Convert raw Float32 audio data to WAV format (like AudioCaptureUploader)
   */
  private convertRawToWav(rawData: Uint8Array): Uint8Array {
    // Raw data is Float32 array in bytes
    const floatView = new Float32Array(rawData.buffer);
    const totalSamples = floatView.length;

    // Convert Float32 (-1.0 to 1.0) to Int16 (-32768 to 32767)
    const pcmData = new Int16Array(totalSamples);
    for (let i = 0; i < totalSamples; i++) {
      const sample = Math.max(-1, Math.min(1, floatView[i]));
      pcmData[i] = sample * 32767;
    }

    // Create WAV header
    const wavHeader = this.createWavHeader(totalSamples, this.sampleRate, 1, 16);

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

  /**
   * Upload audio chunk as WAV file
   */
  private async uploadAudioChunk(sessionId: string, chunkNumber: number, wavData: Uint8Array): Promise<boolean> {
    try {
      const fileName = `${this.audioStorageFolder}/${sessionId}/audio_chunk_${chunkNumber}.wav`;

      const { data, error } = await this.supabaseAuth.getSupabaseClient().storage
        .from(this.storageBucket)
        .upload(fileName, wavData, {
          contentType: 'audio/wav',
          upsert: true
        });

      if (error) {
        this.logError(`Audio upload failed: ${JSON.stringify(error)}`);
        return false;
      }

      return true;

    } catch (error) {
      this.logError(`Failed to upload audio chunk ${chunkNumber}: ${error}`);
      return false;
    }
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
        this.buttonText.text = "Stop Composite Recording";
      } else {
        this.buttonText.text = "Start Composite Recording";
      }
    }
  }

  /**
   * Delay utility using DelayedCallbackEvent (Lens Studio alternative to setTimeout)
   */
  private delay(seconds: number): Promise<void> {
    return new Promise((resolve) => {
      const delayEvent = this.createEvent("DelayedCallbackEvent");
      delayEvent.bind(() => {
        resolve();
      });
      delayEvent.reset(seconds);
    });
  }

  /**
   * Cleanup resources
   */
  private cleanup() {
    // Stop recording if active
    if (this.isRecording) {
      this.stopRecording();
    }

    // Clear any remaining timers
    this.frameTimerEvent = null;
    this.recordingTimer = null;

    // Clear upload queue
    this.frameUploadQueue = [];
  }

  /**
   * Logging helpers
   */
  private log(message: string) {
    if (this.enableDebugLogs) {
      print(`[CompositeCaptureUploader] ${message}`);
    }
  }

  private logError(message: string) {
    print(`[CompositeCaptureUploader] ERROR: ${message}`);
  }
}