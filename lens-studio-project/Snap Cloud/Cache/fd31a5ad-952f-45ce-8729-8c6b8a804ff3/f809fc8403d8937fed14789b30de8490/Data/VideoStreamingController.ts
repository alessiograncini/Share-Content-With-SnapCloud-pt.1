import { RectangleButton } from 'SpectaclesUIKit.lspkg/Scripts/Components/Button/RectangleButton';
import { SnapCloudRequirements } from './SnapCloudRequirements';

/**
 * VideoStreamingController - Live video streaming to Supabase Realtime for real-time viewing
 * Based on Remote ARsistance pattern - streams frames for live viewing, no storage
 *
 * KEY DIFFERENCE from VideoCaptureUploader:
 * - This STREAMS for live viewing (no file storage)
 * - VideoCaptureUploader UPLOADS for video composition (stores files)
 */
@component
export class VideoStreamingController extends BaseScriptComponent {

  // Core Modules
  private cameraModule: CameraModule = require('LensStudio:CameraModule');
  private internetModule: InternetModule = require('LensStudio:InternetModule');

  // Supabase Configuration
  @input
  @hint("Reference to SnapCloudRequirements for centralized Supabase configuration")
  public snapCloudRequirements: SnapCloudRequirements;

  @input
  @hint("Supabase Realtime channel name for live streaming")
  public streamingChannelName: string = "live-video-stream";

  @input
  @hint("Stream quality (lower = better performance, higher = better quality)")
  @widget(new SliderWidget(1, 100, 1))
  public streamQuality: number = 40;

  @input
  @hint("Frames per second for live streaming (lower = less bandwidth)")
  @widget(new SliderWidget(1, 30, 1))
  public streamFPS: number = 30;

  @input
  @hint("Stream resolution scale (0.5 = half resolution)")
  @widget(new SliderWidget(0.1, 1.0, 0.1))
  public resolutionScale: number = 0.6;

  // Composite Texture Configuration
  @input
  @hint("Use composite texture instead of camera capture for streaming")
  public useCompositeTexture: boolean = false;

  @input
  @hint("Pre-composed texture (with AR content) - used when useCompositeTexture is enabled")
  @allowUndefined
  public compositeTexture: Texture;

  // UI Components
  @input
  @hint("Button to start/stop streaming")
  public streamButton: RectangleButton;

  @input
  @hint("Text component to display streaming status")
  @allowUndefined
  public statusText: Text;

  @input
  @hint("Text component to display button state (Start Stream/Stop Stream)")
  @allowUndefined
  public buttonText: Text;

  @input
  @hint("Image component to show local preview")
  @allowUndefined
  public previewImage: Image;

  // Debug Configuration
  @input
  @hint("Enable detailed debug logging")
  public enableDebugLogs: boolean = true;

  // Private State
  private isStreaming: boolean = false;
  private streamSessionId: string = "";
  private frameCount: number = 0;
  private streamStartTime: number = 0;
  private cameraTexture: Texture;
  private cameraTextureProvider: CameraTextureProvider;
  private frameRegistration: any;
  private lastFrameTime: number = 0;

  // Authentication tracking
  private supabaseClient: any;
  private uid: string;
  private isAuthenticated: boolean = false;

  // Supabase Realtime streaming
  private realtimeChannel: any;
  private isRealtimeConnected: boolean = false;

  onAwake() {
    this.log("VideoStreamingController initializing...");

    // Validate requirements
    if (!this.snapCloudRequirements) {
      this.logError("SnapCloudRequirements not configured! Please assign in Inspector.");
      return;
    }

    // Setup button handler
    if (this.streamButton) {
      this.streamButton.onTriggerUp.add(() => {
        this.onStreamButtonPressed();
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

    this.updateStatus("Ready to stream");
    this.updateButtonText();
  }

  /**
   * Initialize Supabase authentication
   */
  private async initializeSupabaseAuthentication() {
    this.log("=== STREAMING AUTHENTICATION START ===");

    if (!this.snapCloudRequirements || !this.snapCloudRequirements.isConfigured()) {
      this.logError("SnapCloudRequirements not configured");
      return;
    }

    const supabaseProject = this.snapCloudRequirements.getSupabaseProject();
    this.log(`Supabase URL: ${supabaseProject.url}`);

    // Create Supabase client
    const { createClient } = require('SupabaseClient.lspkg/supabase-snapcloud');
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

    this.log("Supabase client created for streaming");

    if (this.supabaseClient) {
      await this.signInUser();
      this.initializeCamera();
      this.initializeRealtimeChannel();
    }
  }

  /**
   * Sign in user using Snap Cloud authentication
   */
  private async signInUser() {
    this.log("Attempting Snap Cloud authentication for streaming...");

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
          this.log(`✅ Authenticated for streaming as user: ${this.uid}`);
        } else {
          this.logError("User ID not found in authentication response");
          this.isAuthenticated = false;
        }
      }
    } catch (error) {
      this.logError(`Authentication exception: ${error}`);
      this.isAuthenticated = false;
    }

    this.log("=== STREAMING AUTHENTICATION END ===");
  }

  /**
   * Initialize camera for streaming
   */
  private initializeCamera() {
    try {
      this.log("Initializing camera for streaming...");

      // Create camera request
      const cameraRequest = CameraModule.createCameraRequest();
      cameraRequest.cameraId = CameraModule.CameraId.Default_Color;

      // Request camera texture
      this.cameraTexture = this.cameraModule.requestCamera(cameraRequest);
      this.cameraTextureProvider = this.cameraTexture.control as CameraTextureProvider;

      // Show camera feed in preview (will be overridden if composite texture is used)
      if (this.previewImage && this.cameraTexture) {
        this.previewImage.mainPass.baseTex = this.cameraTexture;
      }

      this.log("Camera initialized for streaming");
      this.updateStatus("Camera ready for streaming");

    } catch (error) {
      this.logError(`Failed to initialize camera for streaming: ${error}`);
      this.updateStatus("Camera initialization failed");
    }
  }

  /**
   * Initialize Supabase Realtime channel for live streaming
   */
  private async initializeRealtimeChannel() {
    try {
      this.log("Initializing Supabase Realtime channel for streaming...");
      this.log(`Streaming channel: ${this.streamingChannelName}`);

      if (!this.supabaseClient) {
        this.logError("Supabase client not initialized");
        return;
      }

      // Create realtime channel for streaming
      this.realtimeChannel = this.supabaseClient.channel(this.streamingChannelName, {
        config: {
          broadcast: { self: false } // Don't receive own broadcasts
        }
      });

      // Listen for viewer connections and control messages
      this.realtimeChannel
        .on("broadcast", { event: "viewer-joined" }, (msg) => {
          this.log(`New viewer joined: ${msg.payload.viewerId}`);
          this.updateStatus(`Streaming to ${msg.payload.viewerId}`);
        })
        .on("broadcast", { event: "viewer-left" }, (msg) => {
          this.log(`Viewer left: ${msg.payload.viewerId}`);
          this.updateStatus("No active viewers");
        })
        .on("broadcast", { event: "stream-control" }, (msg) => {
          this.handleStreamControl(msg.payload);
        });

      // Subscribe to channel
      this.realtimeChannel.subscribe(async (status) => {
        this.log(`Streaming channel status: ${status}`);

        if (status === "SUBSCRIBED") {
          this.log("✅ Streaming channel connected successfully!");
          this.isRealtimeConnected = true;
          this.updateStatus("Ready to stream live");

          // Generate and display stream URL
          this.generateStreamUrl();

        } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          this.log("Streaming channel closed or error occurred");
          this.isRealtimeConnected = false;
          this.updateStatus("Streaming channel disconnected");
        }
      });

    } catch (error) {
      this.logError(`Failed to initialize streaming channel: ${error}`);
      this.updateStatus("Streaming channel initialization failed");
    }
  }

  /**
   * Generate and display streaming URL for viewers
   */
  private generateStreamUrl() {
    // In a real implementation, this would be your web viewer URL
    const baseUrl = this.snapCloudRequirements.getSupabaseUrl().replace('https://', '');
    const streamUrl = `https://your-stream-viewer.com/watch/${this.streamingChannelName}`;

    this.log(`Stream URL generated: ${streamUrl}`);

    // Send stream initialization
    this.sendStreamMessage({
      event: "stream-init",
      payload: {
        channelName: this.streamingChannelName,
        streamerId: this.uid || 'spectacles_user',
        timestamp: Date.now(),
        settings: {
          fps: this.streamFPS,
          quality: this.streamQuality,
          resolution: this.resolutionScale
        }
      }
    });
  }

  /**
   * Handle stream control messages
   */
  private handleStreamControl(payload: any) {
    switch (payload.action) {
      case 'request-higher-quality':
        this.log("Viewer requested higher quality");
        this.streamQuality = Math.min(this.streamQuality + 20, 100);
        break;
      case 'request-lower-quality':
        this.log("Viewer requested lower quality due to bandwidth");
        this.streamQuality = Math.max(this.streamQuality - 20, 20);
        break;
      case 'stop-stream':
        this.log("Stream stopped by viewer/admin");
        this.stopStreaming();
        break;
      default:
        this.log(`Unknown stream control action: ${payload.action}`);
    }
  }

  /**
   * Handle stream button press - toggle streaming
   */
  private onStreamButtonPressed() {
    if (this.isStreaming) {
      this.stopStreaming();
    } else {
      this.startStreaming();
    }
    this.updateButtonText();
  }

  /**
   * Start live streaming
   */
  private startStreaming() {
    if (!this.cameraTextureProvider || !this.isRealtimeConnected) {
      this.logError("Camera or Realtime not ready for streaming");
      return;
    }

    this.log("Starting live streaming...");
    this.isStreaming = true;
    this.streamSessionId = this.generateSessionId();
    this.frameCount = 0;
    this.streamStartTime = Date.now();
    this.lastFrameTime = 0;

    // Update preview to show what will be streamed
    this.updatePreview();

    this.updateStatus("Streaming live...");
    this.updateButtonText();

    // Calculate frame interval based on desired FPS
    const frameInterval = 1000 / this.streamFPS;

    // Subscribe to camera frame updates (Remote ARsistance pattern)
    this.frameRegistration = this.cameraTextureProvider.onNewFrame.add(() => {
      const currentTime = Date.now();

      // Check if we should stream this frame based on FPS
      if (currentTime - this.lastFrameTime >= frameInterval) {
        this.lastFrameTime = currentTime;
        this.streamFrame(currentTime);
      }
    });

    // Notify viewers that stream started
    this.sendStreamMessage({
      event: "stream-started",
      payload: {
        sessionId: this.streamSessionId,
        timestamp: Date.now()
      }
    });
  }

  /**
   * Stream a frame via Realtime (Remote ARsistance pattern)
   */
  private async streamFrame(timestamp: number) {
    if (!this.isStreaming) return;

    this.frameCount++;

    try {
      let textureToStream: Texture;
      let textureSource: string;

      // Choose between composite texture or camera texture
      if (this.useCompositeTexture && this.compositeTexture) {
        textureToStream = this.compositeTexture;
        textureSource = "composite";
      } else {
        textureToStream = this.cameraTexture;
        textureSource = "camera";
      }

      if (!textureToStream) {
        this.logError(`${textureSource} texture not available for streaming`);
        return;
      }

      // Convert texture to base64 with frame marker (like Remote ARsistance)
      const base64Frame = await this.textureToBase64(textureToStream);
      const frameData = base64Frame + "|||FRAME_END|||";

      // Send frame via Realtime broadcast
      this.sendStreamMessage({
        event: "video-frame",
        payload: {
          sessionId: this.streamSessionId,
          frameNumber: this.frameCount,
          timestamp: timestamp,
          frameData: frameData,
          metadata: {
            fps: this.streamFPS,
            quality: this.streamQuality,
            resolution: this.resolutionScale,
            source: textureSource // Track whether using camera or composite
          }
        }
      });

      // Update status (less frequently to avoid spam)
      if (this.frameCount % 10 === 0) {
        const duration = Math.floor((timestamp - this.streamStartTime) / 1000);
        this.updateStatus(`Streaming: ${this.frameCount} frames (${duration}s) - ${textureSource}`);
      }

    } catch (error) {
      this.logError(`Failed to stream frame ${this.frameCount}: ${error}`);
    }
  }

  /**
   * Convert texture to base64 for streaming (optimized for real-time)
   */
  private async textureToBase64(texture: Texture): Promise<string> {
    return new Promise((resolve, reject) => {
      try {
        // Use optimized compression for real-time streaming
        const compressionQuality = this.streamQuality > 70 ?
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
   * Stop live streaming
   */
  private stopStreaming() {
    if (!this.isStreaming) return;

    this.log("Stopping live streaming...");
    this.isStreaming = false;

    // Unsubscribe from frame updates
    if (this.frameRegistration && this.cameraTextureProvider) {
      this.cameraTextureProvider.onNewFrame.remove(this.frameRegistration);
      this.frameRegistration = null;
    }

    // Notify viewers that stream ended
    this.sendStreamMessage({
      event: "stream-ended",
      payload: {
        sessionId: this.streamSessionId,
        timestamp: Date.now(),
        totalFrames: this.frameCount,
        duration: Date.now() - this.streamStartTime
      }
    });

    const duration = (Date.now() - this.streamStartTime) / 1000;
    this.log(`Streaming complete: ${this.frameCount} frames in ${duration.toFixed(1)}s`);
    this.updateStatus(`Stream ended: ${this.frameCount} frames streamed`);
    this.updateButtonText();
  }

  /**
   * Send message via Supabase Realtime
   */
  private sendStreamMessage(message: { event: string, payload: any }) {
    if (this.realtimeChannel && this.isRealtimeConnected) {
      try {
        this.realtimeChannel.send({
          type: "broadcast",
          event: message.event,
          payload: message.payload
        });
      } catch (error) {
        this.logError(`Failed to send stream message: ${error}`);
      }
    }
  }

  /**
   * Generate unique session ID
   */
  private generateSessionId(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 9);
    return `stream_${timestamp}_${random}`;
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
   * Update button text based on streaming state
   */
  private updateButtonText() {
    if (this.buttonText) {
      if (this.isStreaming) {
        this.buttonText.text = "Stop Live Stream";
      } else {
        this.buttonText.text = "Start Live Stream";
      }
    }
  }

  /**
   * Update preview to show what will be streamed
   */
  private updatePreview() {
    if (this.previewImage) {
      if (this.useCompositeTexture && this.compositeTexture) {
        this.previewImage.mainPass.baseTex = this.compositeTexture;
        this.log("Preview updated to show composite texture");
      } else if (this.cameraTexture) {
        this.previewImage.mainPass.baseTex = this.cameraTexture;
        this.log("Preview updated to show camera texture");
      }
    }
  }

  /**
   * Cleanup resources
   */
  private cleanup() {
    // Stop streaming if active
    if (this.isStreaming) {
      this.stopStreaming();
    }

    // Close Realtime connection
    if (this.realtimeChannel && this.isRealtimeConnected) {
      this.log("Closing streaming channel...");
      this.supabaseClient.removeChannel(this.realtimeChannel);
      this.isRealtimeConnected = false;
    }
  }

  /**
   * Logging helpers
   */
  private log(message: string) {
    if (this.enableDebugLogs) {
      print(`[VideoStreamingController] ${message}`);
    }
  }

  private logError(message: string) {
    print(`[VideoStreamingController] ERROR: ${message}`);
  }
}