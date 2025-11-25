import { RectangleButton } from 'SpectaclesUIKit.lspkg/Scripts/Components/Button/RectangleButton';
import { SnapCloudRequirements } from '../Examples/SnapCloudRequirements';
import { createClient, RealtimeChannel } from 'SupabaseClient.lspkg/supabase-snapcloud';

/**
 * VideoStreamController - Optimized video streaming class based on RemoteServiceGateway pattern
 * Efficient frame capture and WebSocket streaming for real-time video
 */
class VideoStreamController {
  private cameraModule: CameraModule = require('LensStudio:CameraModule');
  private cameraTextureProvider: CameraTextureProvider;
  private cameraTexture: Texture;
  private sendRateMS: number = 100; // 10 FPS default
  private isRecording: boolean = false;
  private compressionQuality: CompressionQuality = CompressionQuality.HighQuality;
  private encodingType: EncodingType = EncodingType.Jpg;
  private eventRegistration: any;
  private lastRecordedTime: number = 0;

  // Event callbacks
  public onEncodedFrame: (base64String: string, frameNumber: number, timestamp: number) => void;
  public onStreamingError: (error: string) => void;
  public onStreamingStarted: () => void;
  public onStreamingStopped: () => void;

  constructor(
    sendRateMS: number = 100,
    compressionQuality: CompressionQuality = CompressionQuality.HighQuality,
    encodingType: EncodingType = EncodingType.Jpg
  ) {
    this.sendRateMS = sendRateMS;
    this.compressionQuality = compressionQuality;
    this.encodingType = encodingType;
  }

  /**
   * Initialize camera for streaming
   */
  initializeCamera(): boolean {
    try {
      const cameraRequest = CameraModule.createCameraRequest();
      cameraRequest.cameraId = CameraModule.CameraId.Default_Color;
      this.cameraTexture = this.cameraModule.requestCamera(cameraRequest);
      this.cameraTextureProvider = this.cameraTexture.control as CameraTextureProvider;
      return true;
    } catch (error) {
      if (this.onStreamingError) {
        this.onStreamingError(`Camera initialization failed: ${error}`);
      }
      return false;
    }
  }

  /**
   * Start video frame streaming
   */
  startStreaming(): boolean {
    if (this.isRecording) {
      if (this.onStreamingError) {
        this.onStreamingError("Already streaming");
      }
      return false;
    }

    if (!this.cameraTexture || !this.cameraTextureProvider) {
      if (!this.initializeCamera()) {
        return false;
      }
    }

    let frameNumber = 0;
    this.eventRegistration = this.cameraTextureProvider.onNewFrame.add(() => {
      const currentTime = getTime() * 1000; // Convert to milliseconds

      if (this.lastRecordedTime + this.sendRateMS > currentTime) {
        return;
      }

      this.lastRecordedTime = currentTime;
      frameNumber++;

      Base64.encodeTextureAsync(
        this.cameraTexture,
        (base64String) => {
          if (base64String.length === 0) return;

          if (this.onEncodedFrame) {
            this.onEncodedFrame(base64String, frameNumber, currentTime);
          }
        },
        () => {
          if (this.onStreamingError) {
            this.onStreamingError("Error encoding frame");
          }
        },
        this.compressionQuality,
        this.encodingType
      );
    });

    this.isRecording = true;
    if (this.onStreamingStarted) {
      this.onStreamingStarted();
    }
    return true;
  }

  /**
   * Stop video streaming
   */
  stopStreaming(): boolean {
    if (!this.isRecording) {
      if (this.onStreamingError) {
        this.onStreamingError("Not currently streaming");
      }
      return false;
    }

    if (this.cameraTextureProvider && this.eventRegistration) {
      this.cameraTextureProvider.onNewFrame.remove(this.eventRegistration);
      this.eventRegistration = null;
    }

    this.isRecording = false;
    if (this.onStreamingStopped) {
      this.onStreamingStopped();
    }
    return true;
  }

  /**
   * Get current camera texture for preview
   */
  getCameraTexture(): Texture {
    return this.cameraTexture;
  }

  /**
   * Check if currently streaming
   */
  isStreaming(): boolean {
    return this.isRecording;
  }

  /**
   * Update streaming rate
   */
  setFrameRate(fps: number) {
    this.sendRateMS = 1000 / fps;
  }
}

/**
 * VideoCaptureUploader - Captures frames from Spectacles camera and uploads to Supabase storage
 * This script handles Phase 1 of the video capture mission: asynchronous frame capture and upload
 */
@component
export class VideoCaptureUploader extends BaseScriptComponent {

  // Core Modules
  private cameraModule: CameraModule = require('LensStudio:CameraModule');
  private internetModule: InternetModule = require('LensStudio:InternetModule');

  // Video streaming controller (similar to Gemini Live pattern)
  private videoController: VideoStreamController;

  // Supabase Configuration
  @input
  @hint("Reference to SnapCloudRequirements for centralized Supabase configuration")
  public snapCloudRequirements: SnapCloudRequirements;

  @input
  @hint("Supabase Storage bucket name for video frames")
  public storageBucket: string = "specs-bucket";

  @input
  @hint("Batch size for frame uploads (reduces individual requests)")
  @widget(new SliderWidget(1, 10, 1))
  public batchSize: number = 3;

  @input
  @hint("Realtime channel name for frame streaming")
  public realtimeChannelName: string = "video-frames";

  @input
  @hint("Use Supabase Realtime for continuous frame streaming instead of REST API")
  public useRealtimeStreaming: boolean = false;

  // Camera Configuration - using string to avoid enum input issues
  private cameraIdToUse: CameraModule.CameraId = CameraModule.CameraId.Default_Color;

  @input
  @hint("Image quality for JPEG compression (0-100)")
  @widget(new SliderWidget(1, 100, 1))
  public imageQuality: number = 75;

  @input
  @hint("Frames per second for continuous capture")
  @widget(new SliderWidget(1, 30, 1))
  public captureFrameRate: number = 10;

  @input
  @hint("Maximum recording duration in seconds")
  @widget(new SliderWidget(1, 60, 1))
  public maxRecordingDuration: number = 30;

  // UI Components
  @input
  @hint("Button to start/stop recording")
  public recordButton: RectangleButton;

  @input
  @hint("Text component to display status")
  @allowUndefined
  public statusText: Text;

  @input
  @hint("Text component to display button state (Start/Stop)")
  @allowUndefined
  public buttonText: Text;

  @input
  @hint("Image component to display captured frame preview")
  @allowUndefined
  public previewImage: Image;

  // Debug Configuration
  @input
  @hint("Enable detailed debug logging")
  public enableDebugLogs: boolean = true;

  @input
  @hint("Test with single frame capture before continuous")
  public testSingleFrame: boolean = true;

  // Private State
  private isRecording: boolean = false;
  private sessionId: string = "";
  private frameCount: number = 0;
  private recordingStartTime: number = 0;
  private cameraTexture: Texture;
  private cameraTextureProvider: CameraTextureProvider;
  private frameRegistration: any; // EventRegistration type
  private frameBuffer: Array<{ texture: Texture, timestamp: number }> = [];
  private uploadQueue: Array<{ frameNumber: number, data: Uint8Array, timestamp: number }> = [];
  private isUploading: boolean = false;

  // Authentication tracking (like TableConnector)
  private supabaseClient: any;
  private uid: string;
  private isAuthenticated: boolean = false;

  // Supabase Realtime streaming
  private realtimeChannel: RealtimeChannel;
  private isRealtimeConnected: boolean = false;

  onAwake() {
    this.log("VideoCaptureUploader initializing...");

    // Camera is already set as private property

    // Validate requirements
    if (!this.snapCloudRequirements) {
      this.logError("SnapCloudRequirements not configured! Please assign in Inspector.");
      return;
    }

    // Setup button handler
    if (this.recordButton) {
      this.recordButton.onTriggerUp.add(() => {
        this.onRecordButtonPressed();
      });
    }

    // Initialize camera and authentication on start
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
   * Initialize Supabase authentication (like TableConnector)
   */
  private async initializeSupabaseAuthentication() {
    this.log("=== AUTHENTICATION TEST START ===");

    if (!this.snapCloudRequirements || !this.snapCloudRequirements.isConfigured()) {
      this.logError("SnapCloudRequirements not configured");
      return;
    }

    const supabaseProject = this.snapCloudRequirements.getSupabaseProject();
    this.log(`Supabase URL: ${supabaseProject.url}`);

    // Create Supabase client (same as TableConnector)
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

    // Initialize camera after authentication check
    this.initializeCamera();

    // Initialize Supabase Realtime if enabled
    if (this.useRealtimeStreaming) {
      this.initializeRealtimeChannel();
    }
  }

  /**
   * Sign in user using Snap Cloud authentication (like TableConnector)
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
        this.log("❌ AUTHENTICATION STATUS: FAILED");
      } else {
        const { user, session } = data;
        this.log("✅ AUTHENTICATION STATUS: SUCCESS");
        this.log(`User ID: ${user?.id || 'undefined'}`);
        this.log(`Session exists: ${session ? 'YES' : 'NO'}`);

        if (user?.id) {
          this.uid = user.id;
          this.isAuthenticated = true;
          this.log(`Authenticated as user: ${this.uid}`);
        } else {
          this.logError("User ID not found in authentication response");
          this.isAuthenticated = false;
        }
      }
    } catch (error) {
      this.logError(`Authentication exception: ${error}`);
      this.isAuthenticated = false;
    }

    this.log("=== AUTHENTICATION TEST END ===");
    this.log(`Final authentication status: ${this.isAuthenticated ? 'AUTHENTICATED' : 'NOT AUTHENTICATED'}`);
  }

  /**
   * Initialize Supabase Realtime channel for frame streaming
   */
  private async initializeRealtimeChannel() {
    try {
      this.log("Initializing Supabase Realtime channel...");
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
        .on("broadcast", { event: "frame-ack" }, (msg) => {
          this.log(`Frame ${msg.payload.frameNumber} acknowledged by server`);
        })
        .on("broadcast", { event: "session-control" }, (msg) => {
          this.log(`Session control: ${msg.payload.action}`);
          this.handleSessionControl(msg.payload);
        });

      // Subscribe to channel
      this.realtimeChannel.subscribe(async (status) => {
        this.log(`Realtime channel status: ${status}`);

        if (status === "SUBSCRIBED") {
          this.log("✅ Supabase Realtime connected successfully!");
          this.isRealtimeConnected = true;
          this.updateStatus("Realtime connected");

          // Send initial session info
          this.sendRealtimeMessage({
            event: "session-init",
            payload: {
              sessionId: this.sessionId || 'preview',
              userId: this.uid || 'spectacles_user',
              timestamp: Date.now()
            }
          });
        } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          this.log("Realtime channel closed or error occurred");
          this.isRealtimeConnected = false;
          this.updateStatus("Realtime disconnected");
        }
      });

    } catch (error) {
      this.logError(`Failed to initialize Realtime channel: ${error}`);
      this.updateStatus("Realtime initialization failed");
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
        this.logError(`Failed to send Realtime message: ${error}`);
      }
    }
  }

  /**
   * Handle session control messages
   */
  private handleSessionControl(payload: any) {
    switch (payload.action) {
      case 'pause':
        this.log("Session paused by server");
        break;
      case 'resume':
        this.log("Session resumed by server");
        break;
      case 'stop':
        this.log("Session stopped by server");
        this.stopRecording();
        break;
      default:
        this.log(`Unknown session control action: ${payload.action}`);
    }
  }

  /**
   * Initialize video streaming controller and camera
   */
  private initializeCamera() {
    try {
      this.log("Initializing video stream controller...");

      // Calculate frame rate based on settings
      const frameRateMS = 1000 / this.captureFrameRate;

      // Create video controller with optimized settings
      this.videoController = new VideoStreamController(
        frameRateMS,
        CompressionQuality.HighQuality,
        EncodingType.Jpg
      );

      // Set up event handlers
      this.videoController.onEncodedFrame = (base64String, frameNumber, timestamp) => {
        this.handleEncodedFrame(base64String, frameNumber, timestamp);
      };

      this.videoController.onStreamingError = (error) => {
        this.logError(`Streaming error: ${error}`);
        this.updateStatus(`Streaming error: ${error}`);
      };

      this.videoController.onStreamingStarted = () => {
        this.log("Video streaming started");
        this.updateStatus("Recording...");
      };

      this.videoController.onStreamingStopped = () => {
        this.log("Video streaming stopped");
        this.updateStatus(`Complete: ${this.frameCount} frames uploaded`);
      };

      // Initialize camera
      if (this.videoController.initializeCamera()) {
        // Show camera feed in preview
        if (this.previewImage) {
          this.previewImage.mainPass.baseTex = this.videoController.getCameraTexture();
        }

        this.log("Video stream controller initialized successfully");
        this.updateStatus("Camera ready");
      } else {
        this.logError("Failed to initialize camera in video controller");
        this.updateStatus("Camera initialization failed");
      }

    } catch (error) {
      this.logError(`Failed to initialize video controller: ${error}`);
      this.updateStatus("Video controller initialization failed");
    }
  }

  /**
   * Handle record button press - toggle recording
   */
  private onRecordButtonPressed() {
    if (this.isRecording) {
      this.stopRecording();
    } else {
      if (this.testSingleFrame) {
        this.captureSingleFrame();
      } else {
        this.startRecording();
      }
    }
    this.updateButtonText();
  }

  /**
   * Capture a single frame for testing using continuous camera stream
   */
  private async captureSingleFrame() {
    this.log("Capturing single test frame...");
    this.updateStatus("Capturing frame...");

    try {
      // Ensure camera is initialized
      if (!this.cameraTexture || !this.cameraTextureProvider) {
        this.logError("Camera not initialized for single frame capture");
        this.updateStatus("Camera not ready");
        return;
      }

      // Generate session ID for this capture
      this.sessionId = this.generateSessionId();

      // Get current frame from the continuous stream
      const currentTexture = this.cameraTexture;

      this.log("Frame captured from continuous stream, preparing for upload...");

      // Show in preview
      if (this.previewImage) {
        this.previewImage.mainPass.baseTex = currentTexture;
      }

      // Convert texture to uploadable data
      const frameData = await this.textureToJPEG(currentTexture);

      // Upload frame (WebSocket or REST API)
      const uploadSuccess = await this.uploadFrame(
        this.sessionId,
        0,
        frameData,
        Date.now()
      );

      if (uploadSuccess) {
        this.log("Single frame uploaded successfully!");
        this.updateStatus("Frame uploaded!");
      } else {
        this.logError("Failed to upload frame");
        this.updateStatus("Upload failed");
      }

    } catch (error) {
      this.logError(`Single frame capture failed: ${error}`);
      this.updateStatus("Capture failed");
    }
  }

  /**
   * Start continuous frame recording
   */
  private startRecording() {
    if (!this.cameraTextureProvider) {
      this.logError("Camera not initialized");
      return;
    }

    this.log("Starting continuous recording...");
    this.isRecording = true;
    this.sessionId = this.generateSessionId();
    this.frameCount = 0;
    this.recordingStartTime = Date.now();
    this.frameBuffer = [];
    this.uploadQueue = [];

    this.updateStatus("Recording...");
    this.updateButtonText();

    // Calculate frame interval based on desired FPS
    const frameInterval = 1000 / this.captureFrameRate;
    let lastFrameTime = Date.now();

    // Subscribe to camera frame updates
    this.frameRegistration = this.cameraTextureProvider.onNewFrame.add((cameraFrame) => {
      const currentTime = Date.now();

      // Check if we should capture this frame based on FPS
      if (currentTime - lastFrameTime >= frameInterval) {
        lastFrameTime = currentTime;
        this.processFrame(currentTime);
      }

      // Check max duration
      if (currentTime - this.recordingStartTime >= this.maxRecordingDuration * 1000) {
        this.stopRecording();
      }
    });
  }

  /**
   * Process and queue a frame for upload
   */
  private async processFrame(timestamp: number) {
    if (!this.isRecording || !this.cameraTexture) return;

    this.frameCount++;

    try {
      // Convert texture to JPEG data
      const frameData = await this.textureToJPEG(this.cameraTexture);

      // Add to upload queue
      this.uploadQueue.push({
        frameNumber: this.frameCount,
        data: frameData,
        timestamp: timestamp
      });

      // Process upload queue
      this.processUploadQueue();

      // Update status
      const duration = Math.floor((timestamp - this.recordingStartTime) / 1000);
      this.updateStatus(`Recording: ${this.frameCount} frames (${duration}s)`);

    } catch (error) {
      this.logError(`Failed to process frame ${this.frameCount}: ${error}`);
    }
  }

  /**
   * Process the upload queue in batches for better performance
   */
  private async processUploadQueue() {
    if (this.isUploading || this.uploadQueue.length === 0) return;

    this.isUploading = true;

    // Process frames in batches to reduce individual requests
    while (this.uploadQueue.length > 0) {
      const batch = this.uploadQueue.splice(0, this.batchSize);

      // Upload frames in parallel within the batch
      const uploadPromises = batch.map(frame =>
        this.uploadFrame(
          this.sessionId,
          frame.frameNumber,
          frame.data,
          frame.timestamp
        )
      );

      try {
        await Promise.all(uploadPromises);
        this.log(`Uploaded batch of ${batch.length} frames`);
      } catch (error) {
        this.logError(`Batch upload failed: ${error}`);
        // Continue with next batch rather than stopping completely
      }

      // Small delay between batches to avoid overwhelming the server
      await this.delay(100);
    }

    this.isUploading = false;
  }

  /**
   * Simple delay helper using DelayedCallbackEvent
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const delayedEvent = this.createEvent('DelayedCallbackEvent');
      delayedEvent.bind(() => {
        resolve();
      });
      delayedEvent.reset(ms / 1000);
    });
  }

  /**
   * Stop recording and finalize uploads
   */
  private async stopRecording() {
    if (!this.isRecording) return;

    this.log("Stopping recording...");
    this.isRecording = false;

    // Unsubscribe from frame updates
    if (this.frameRegistration && this.cameraTextureProvider) {
      this.cameraTextureProvider.onNewFrame.remove(this.frameRegistration);
      this.frameRegistration = null;
    }

    // Wait for remaining uploads
    this.updateStatus("Finalizing uploads...");
    await this.processUploadQueue();

    // Skip session metadata for now to avoid 404 errors
    // await this.createSessionMetadata();

    const duration = (Date.now() - this.recordingStartTime) / 1000;
    this.log(`Recording complete: ${this.frameCount} frames in ${duration.toFixed(1)}s`);
    this.updateStatus(`Complete: ${this.frameCount} frames uploaded`);
    this.updateButtonText();
  }

  /**
   * Convert texture to JPEG data using Base64 encoding
   * Uses the built-in Base64.encodeTextureAsync API
   */
  private async textureToJPEG(texture: Texture): Promise<Uint8Array> {
    return new Promise((resolve, reject) => {
      try {
        this.log("Converting texture to JPEG using Base64.encodeTextureAsync...");

        // Get texture dimensions for logging
        const width = texture.getWidth();
        const height = texture.getHeight();
        this.log(`Texture dimensions: ${width}x${height}`);

        // Use Base64.encodeTextureAsync to get the real image data
        Base64.encodeTextureAsync(
          texture,
          (encodedString: string) => {
            // Success callback
            this.log(`Successfully encoded texture to Base64 (${encodedString.length} characters)`);
            this.log(`Base64 preview: ${encodedString.substring(0, 100)}...`);

            try {
              // Convert base64 string to Uint8Array
              const binaryData = this.base64ToUint8Array(encodedString);
              this.log(`Converted to ${binaryData.length} bytes of binary data`);
              resolve(binaryData);
            } catch (conversionError) {
              this.logError(`Failed to convert Base64 to Uint8Array: ${conversionError}`);
              reject(conversionError);
            }
          },
          () => {
            // Failure callback
            this.logError("Base64.encodeTextureAsync failed");
            reject(new Error("Base64 encoding failed"));
          },
          CompressionQuality.HighQuality,
          EncodingType.Jpg
        );
      } catch (error) {
        this.logError(`Error in textureToJPEG: ${error}`);
        reject(error);
      }
    });
  }

  /**
   * Convert Base64 string to Uint8Array for binary upload
   */
  private base64ToUint8Array(base64String: string): Uint8Array {
    // Remove data URL prefix if present (e.g., "data:image/jpeg;base64,")
    const base64Data = base64String.includes(',') ? base64String.split(',')[1] : base64String;

    // Decode base64 to binary
    const binaryString = this.decodeBase64(base64Data);
    const bytes = new Uint8Array(binaryString.length);

    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    return bytes;
  }

  /**
   * Simple Base64 decoder (since atob might not be available in Lens Studio)
   */
  private decodeBase64(base64: string): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let result = '';
    let i = 0;

    // Remove any padding
    base64 = base64.replace(/[^A-Za-z0-9+/]/g, '');

    while (i < base64.length) {
      const encoded1 = chars.indexOf(base64.charAt(i++));
      const encoded2 = chars.indexOf(base64.charAt(i++));
      const encoded3 = chars.indexOf(base64.charAt(i++));
      const encoded4 = chars.indexOf(base64.charAt(i++));

      const bitmap = (encoded1 << 18) | (encoded2 << 12) | (encoded3 << 6) | encoded4;

      result += String.fromCharCode((bitmap >> 16) & 255);

      if (encoded3 !== 64) {
        result += String.fromCharCode((bitmap >> 8) & 255);
      }

      if (encoded4 !== 64) {
        result += String.fromCharCode(bitmap & 255);
      }
    }

    return result;
  }

  /**
   * Upload frame using WebSocket or REST API based on configuration
   */
  private async uploadFrame(
    sessionId: string,
    frameNumber: number,
    data: Uint8Array,
    timestamp: number
  ): Promise<boolean> {
    if (this.useRealtimeStreaming && this.isRealtimeConnected) {
      return this.uploadFrameViaRealtime(sessionId, frameNumber, data, timestamp);
    } else {
      return this.uploadFrameToSupabase(sessionId, frameNumber, data, timestamp);
    }
  }

  /**
   * Upload frame via Supabase Realtime
   */
  private async uploadFrameViaRealtime(
    sessionId: string,
    frameNumber: number,
    data: Uint8Array,
    timestamp: number
  ): Promise<boolean> {
    try {
      this.log(`Streaming frame ${frameNumber} via Supabase Realtime...`);

      // Convert binary data to Base64 for transmission via Realtime
      // Note: Realtime only supports JSON, so binary data must be encoded
      const base64Data = this.uint8ArrayToBase64(data);

      // Send frame data via Realtime broadcast
      this.sendRealtimeMessage({
        event: "video-frame",
        payload: {
          sessionId: sessionId,
          frameNumber: frameNumber,
          timestamp: timestamp,
          dataSize: data.length,
          format: 'jpeg',
          frameData: base64Data
        }
      });

      this.log(`✅ Frame ${frameNumber} streamed via Realtime (${data.length} bytes)`);
      return true;

    } catch (error) {
      this.logError(`Failed to stream frame ${frameNumber} via Realtime: ${error}`);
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
   * Upload frame to Supabase storage - fallback method
   */
  private async uploadFrameToSupabase(
    sessionId: string,
    frameNumber: number,
    data: Uint8Array,
    timestamp: number
  ): Promise<boolean> {
    try {
      // Log authentication status before upload
      this.log("=== UPLOAD AUTHENTICATION CHECK ===");
      this.log(`Authentication status: ${this.isAuthenticated ? 'AUTHENTICATED' : 'NOT AUTHENTICATED'}`);
      this.log(`User ID: ${this.uid || 'undefined'}`);
      this.log(`Supabase client exists: ${this.supabaseClient ? 'YES' : 'NO'}`);

      const fileName = `frames/${sessionId}/frame_${String(frameNumber).padStart(5, '0')}.jpg`;

      // Simplified upload URL - direct to bucket
      const uploadUrl = `${this.snapCloudRequirements.getSupabaseUrl()}/storage/v1/object/${this.storageBucket}/${fileName}`;

      this.log(`Uploading frame ${frameNumber} to ${fileName}`);
      this.log(`Upload URL: ${uploadUrl}`);

      // Use Supabase client for upload (like working example)
      if (!this.supabaseClient || !this.isAuthenticated) {
        this.logError("Supabase client not initialized or not authenticated");
        return false;
      }

      this.log("Using Supabase client for upload (like working example)");
      this.log(`Data size: ${data.length} bytes`);
      this.log(`Bucket: ${this.storageBucket}`);
      this.log(`File path: ${fileName}`);

      try {
        const { data: uploadData, error } = await this.supabaseClient.storage
          .from(this.storageBucket)
          .upload(fileName, data, {
            contentType: 'image/jpeg',
            upsert: false
          });

        this.log("Upload request completed");

        if (error) {
          this.logError(`❌ Supabase client upload failed: ${JSON.stringify(error)}`);
          return false;
        } else {
          this.log(`✅ Frame ${frameNumber} uploaded successfully using Supabase client!`);
          this.log(`Upload data: ${JSON.stringify(uploadData)}`);

          // Skip database tracking for now to avoid 404 errors
          // await this.trackFrameInDatabase(sessionId, frameNumber, fileName, timestamp);

          return true;
        }
      } catch (uploadError) {
        this.logError(`❌ Upload exception: ${uploadError}`);
        return false;
      }

    } catch (error) {
      this.logError(`Failed to upload frame ${frameNumber}: ${error}`);
      return false;
    }
  }

  /**
   * Track uploaded frame in database
   */
  private async trackFrameInDatabase(
    sessionId: string,
    frameNumber: number,
    storagePath: string,
    timestamp: number
  ) {
    try {
      const url = `${this.snapCloudRequirements.getRestApiUrl()}frame_uploads`;

      const body = JSON.stringify({
        session_id: sessionId,
        frame_number: frameNumber,
        timestamp_ms: timestamp,
        storage_path: storagePath
      });

      const response = await this.internetModule.fetch(url, {
        method: 'POST',
        headers: this.snapCloudRequirements.getSupabaseHeaders(),
        body: body
      });

      if (response.status !== 201) {
        this.logError(`Failed to track frame in database: ${response.status}`);
      }

    } catch (error) {
      this.logError(`Database tracking failed: ${error}`);
    }
  }

  /**
   * Create session metadata in database
   */
  private async createSessionMetadata() {
    try {
      const url = `${this.snapCloudRequirements.getRestApiUrl()}video_sessions`;

      const duration = Date.now() - this.recordingStartTime;

      const body = JSON.stringify({
        id: this.sessionId,
        user_id: 'spectacles_user', // Would get actual user ID in production
        status: 'uploaded',
        frame_count: this.frameCount,
        fps: this.captureFrameRate,
        duration_ms: duration,
        metadata: {
          camera_id: this.cameraIdToUse,
          quality: this.imageQuality,
          bucket: this.storageBucket
        }
      });

      const response = await this.internetModule.fetch(url, {
        method: 'POST',
        headers: this.snapCloudRequirements.getSupabaseHeaders(),
        body: body
      });

      if (response.status === 201) {
        this.log(`Session metadata created for ${this.sessionId}`);
      } else {
        this.logError(`Failed to create session metadata: ${response.status}`);
      }

    } catch (error) {
      this.logError(`Session metadata creation failed: ${error}`);
    }
  }

  /**
   * Generate unique session ID
   */
  private generateSessionId(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 9);
    return `session_${timestamp}_${random}`;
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
        this.buttonText.text = "Stop Recording Video";
      } else {
        this.buttonText.text = "Start Recording Video";
      }
    }
  }

  /**
   * Cleanup resources
   */
  private cleanup() {
    if (this.frameRegistration && this.cameraTextureProvider) {
      this.cameraTextureProvider.onNewFrame.remove(this.frameRegistration);
      this.frameRegistration = null;
    }

    // Close Realtime connection
    if (this.realtimeChannel && this.isRealtimeConnected) {
      this.log("Closing Realtime connection...");
      this.supabaseClient.removeChannel(this.realtimeChannel);
      this.isRealtimeConnected = false;
    }

    this.frameBuffer = [];
    this.uploadQueue = [];
  }

  /**
   * Logging helpers
   */
  private log(message: string) {
    if (this.enableDebugLogs) {
      print(`[VideoCaptureUploader] ${message}`);
    }
  }

  private logError(message: string) {
    print(`[VideoCaptureUploader] ERROR: ${message}`);
  }
}