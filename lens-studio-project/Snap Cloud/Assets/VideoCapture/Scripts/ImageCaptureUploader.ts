import { RectangleButton } from 'SpectaclesUIKit.lspkg/Scripts/Components/Button/RectangleButton';
import { SnapCloudRequirements } from './SnapCloudRequirements';
import { createClient } from 'SupabaseClient.lspkg/supabase-snapcloud';

/**
 * ImageCaptureUploader - Simple single image capture and upload to Supabase
 * Handles one-shot image capture from Spectacles camera
 */
@component
export class ImageCaptureUploader extends BaseScriptComponent {

  // Core Modules
  private cameraModule: CameraModule = require('LensStudio:CameraModule');

  // Supabase Configuration
  @input
  @hint("Reference to SnapCloudRequirements for centralized Supabase configuration")
  public snapCloudRequirements: SnapCloudRequirements;

  @input
  @hint("Supabase Storage bucket name for images")
  public storageBucket: string = "specs-bucket";

  // Camera Configuration
  private cameraIdToUse: CameraModule.CameraId = CameraModule.CameraId.Default_Color;

  @input
  @hint("Image quality for JPEG compression (0-100)")
  @widget(new SliderWidget(1, 100, 1))
  public imageQuality: number = 85;

  // Composite Image Configuration
  @input
  @hint("Use composite image instead of camera capture")
  public useCompositeTexture: boolean = false;

  @input
  @hint("Pre-composed texture (with AR content) - used when useCompositeTexture is enabled")
  @allowUndefined
  public compositeTexture: Texture;

  // UI Components
  @input
  @hint("Button to capture image (texture-based)")
  public captureButton: RectangleButton;

  @input
  @hint("Button to capture high-quality still image (Camera Module API)")
  @allowUndefined
  public stillCaptureButton: RectangleButton;

  @input
  @hint("Text component to display status")
  @allowUndefined
  public statusText: Text;

  @input
  @hint("Image component to display captured frame preview")
  @allowUndefined
  public previewImage: Image;

  // Debug Configuration
  @input
  @hint("Enable detailed debug logging")
  public enableDebugLogs: boolean = true;

  // Private State
  private cameraTexture: Texture;
  private isCapturing: boolean = false;

  // Authentication tracking
  private supabaseClient: any;
  private uid: string;
  private isAuthenticated: boolean = false;

  onAwake() {
    this.log("ImageCaptureUploader initializing...");

    // Validate requirements
    if (!this.snapCloudRequirements) {
      this.logError("SnapCloudRequirements not configured! Please assign in Inspector.");
      return;
    }

    // Setup button handlers
    if (this.captureButton) {
      this.captureButton.onTriggerUp.add(() => {
        this.onCaptureButtonPressed();
      });
    }

    if (this.stillCaptureButton) {
      this.stillCaptureButton.onTriggerUp.add(() => {
        this.onStillCaptureButtonPressed();
      });
    }

    // Initialize on start
    this.createEvent("OnStartEvent").bind(() => {
      this.initializeSupabaseAuthentication();
    });

    this.updateStatus("Ready to capture");
  }

  /**
   * Initialize Supabase authentication
   */
  private async initializeSupabaseAuthentication() {
    this.log("=== AUTHENTICATION START ===");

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

    // Initialize camera after authentication
    this.initializeCamera();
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

    this.log("=== AUTHENTICATION END ===");
  }

  /**
   * Initialize camera request and texture
   */
  private initializeCamera() {
    try {
      this.log("Initializing camera...");

      // Create camera request
      const cameraRequest = CameraModule.createCameraRequest();
      cameraRequest.cameraId = this.cameraIdToUse;

      // Request camera texture
      this.cameraTexture = this.cameraModule.requestCamera(cameraRequest);

      // Show appropriate preview texture
      this.updatePreviewTexture();

      this.log("Camera initialized successfully");
      this.updateStatus("Ready - tap to capture");

    } catch (error) {
      this.logError(`Failed to initialize camera: ${error}`);
      this.updateStatus("Camera initialization failed");
    }
  }

  /**
   * Handle capture button press (texture-based)
   */
  private onCaptureButtonPressed() {
    if (this.isCapturing) {
      this.log("Capture already in progress, ignoring button press");
      return;
    }

    this.captureImage();
  }

  /**
   * Handle still capture button press (Camera Module API)
   */
  private onStillCaptureButtonPressed() {
    if (this.isCapturing) {
      this.log("Capture already in progress, ignoring button press");
      return;
    }

    this.captureStillImage();
  }

  /**
   * Capture a single image and upload
   */
  private async captureImage() {
    this.log("Starting image capture...");
    this.isCapturing = true;
    this.updateStatus("Capturing...");

    try {
      // Determine which texture to use
      let textureToCapture: Texture;

      if (this.useCompositeTexture && this.compositeTexture) {
        // Use the pre-composed texture (AR content included)
        textureToCapture = this.compositeTexture;
        this.log("Using composite texture (AR content included)");
        this.updateStatus("Capturing composite image...");
      } else {
        // Use camera texture (raw camera feed)
        if (!this.cameraTexture) {
          this.logError("Camera not initialized");
          this.updateStatus("Camera not ready");
          return;
        }
        textureToCapture = this.cameraTexture;
        this.log("Using camera texture (raw camera feed)");
        this.updateStatus("Capturing camera image...");
      }

      // Convert texture to JPEG data using Base64
      const imageData = await this.textureToJPEG(textureToCapture);

      // Generate unique filename with appropriate prefix
      const fileName = this.generateImageFileName();

      // Upload to Supabase
      const uploadSuccess = await this.uploadImageToSupabase(fileName, imageData);

      if (uploadSuccess) {
        const captureType = this.useCompositeTexture ? "composite image" : "camera image";
        this.log(`${captureType} captured and uploaded successfully!`);
        this.updateStatus(`${captureType} uploaded!`);
      } else {
        this.logError("Failed to upload image");
        this.updateStatus("Upload failed");
      }

    } catch (error) {
      this.logError(`Image capture failed: ${error}`);
      this.updateStatus("Capture failed");
    } finally {
      this.isCapturing = false;
    }
  }

  /**
   * Capture high-quality still image using Camera Module API
   */
  private async captureStillImage() {
    this.log("Starting high-quality still image capture...");
    this.isCapturing = true;
    this.updateStatus("Capturing still image...");

    try {
      // Check if still image capture is available
      this.log("Checking Camera Module availability...");

      if (!this.cameraModule) {
        throw new Error("Camera Module not initialized");
      }

      // Create image request using Camera Module API
      this.log("Creating image request...");
      const imageRequest = CameraModule.createImageRequest();

      // Set the camera ID (REQUIRED!)
      // Note: Using type assertion because Lens Studio type definitions may be incomplete
      (imageRequest as any).cameraId = this.cameraIdToUse;
      this.log(`Set camera ID to: ${this.cameraIdToUse}`);

      this.log("Requesting still image from Camera Module...");

      // Request the high-quality still image
      const imageFrame = await this.cameraModule.requestImage(imageRequest);

      // Log timestamp if available
      const timestamp = (imageFrame as any).timestampMillis;
      if (timestamp !== undefined) {
        this.log(`Still image captured successfully at timestamp: ${timestamp}ms`);
      } else {
        this.log("Still image captured successfully");
      }

      // Get the texture from the image frame
      const stillTexture = imageFrame.texture;

      if (!stillTexture) {
        throw new Error("Received null texture from image frame");
      }

      this.log(`Still texture dimensions: ${stillTexture.getWidth()}x${stillTexture.getHeight()}`);

      // Show in preview if available
      if (this.previewImage && stillTexture) {
        this.previewImage.mainPass.baseTex = stillTexture;
        this.log("Updated preview with still image");
      }

      // Convert texture to JPEG data
      this.log("Converting still image to JPEG...");
      const imageData = await this.textureToJPEG(stillTexture);

      // Generate filename for still image
      const fileName = this.generateStillImageFileName();

      // Upload to Supabase
      this.log("Uploading still image to Supabase...");
      const uploadSuccess = await this.uploadImageToSupabase(fileName, imageData);

      if (uploadSuccess) {
        this.log("High-quality still image captured and uploaded successfully!");
        this.updateStatus("Still image uploaded!");
      } else {
        this.logError("Failed to upload still image");
        this.updateStatus("Still upload failed");
      }

    } catch (error) {
      this.logError(`Still image capture failed: ${error}`);

      // Provide more helpful error messages
      const errorStr = error.toString();
      if (errorStr.includes("not supported") || errorStr.includes("not available")) {
        this.updateStatus("Still capture not supported");
        this.log("HINT: Still image capture requires camera permissions");
        this.log("HINT: Check that your lens has 'Request Camera' capability enabled");
        this.log("HINT: Try using the regular capture button instead");
      } else if (errorStr.includes("requirements") || errorStr.includes("permission")) {
        this.updateStatus("Camera permission required");
        this.log("HINT: Enable 'Request Camera' in Project Info > Capabilities");
      } else {
        this.updateStatus(`Capture error: ${errorStr}`);
      }
    } finally {
      this.isCapturing = false;
    }
  }

  /**
   * Convert texture to JPEG data using Base64 encoding
   */
  private async textureToJPEG(texture: Texture): Promise<Uint8Array> {
    return new Promise((resolve, reject) => {
      try {
        this.log("Converting texture to JPEG using Base64.encodeTextureAsync...");

        const width = texture.getWidth();
        const height = texture.getHeight();
        this.log(`Texture dimensions: ${width}x${height}`);

        // Use Base64.encodeTextureAsync to get the real image data
        Base64.encodeTextureAsync(
          texture,
          (encodedString: string) => {
            this.log(`Successfully encoded texture to Base64 (${encodedString.length} characters)`);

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
    const base64Data = base64String.includes(',') ? base64String.split(',')[1] : base64String;
    const binaryString = this.decodeBase64(base64Data);
    const bytes = new Uint8Array(binaryString.length);

    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    return bytes;
  }

  /**
   * Simple Base64 decoder
   */
  private decodeBase64(base64: string): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let result = '';
    let i = 0;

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
   * Upload image to Supabase storage
   */
  private async uploadImageToSupabase(fileName: string, data: Uint8Array): Promise<boolean> {
    try {
      this.log(`Uploading image to ${fileName}`);

      if (!this.supabaseClient || !this.isAuthenticated) {
        this.logError("Supabase client not initialized or not authenticated");
        return false;
      }

      this.log(`Data size: ${data.length} bytes`);
      this.log(`Bucket: ${this.storageBucket}`);
      this.log(`File path: ${fileName}`);

      const { data: uploadData, error } = await this.supabaseClient.storage
        .from(this.storageBucket)
        .upload(fileName, data, {
          contentType: 'image/jpeg',
          upsert: true
        });

      if (error) {
        this.logError(`❌ Upload failed: ${JSON.stringify(error)}`);
        return false;
      } else {
        this.log(`✅ Image uploaded successfully!`);
        this.log(`Upload data: ${JSON.stringify(uploadData)}`);
        return true;
      }

    } catch (error) {
      this.logError(`Failed to upload image: ${error}`);
      return false;
    }
  }

  /**
   * Generate unique image filename (texture-based capture)
   */
  private generateImageFileName(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 9);
    const prefix = this.useCompositeTexture ? "composite" : "camera";
    return `images/${prefix}_image_${timestamp}_${random}.jpg`;
  }

  /**
   * Generate unique filename for still image capture
   */
  private generateStillImageFileName(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 9);
    return `images/still_image_${timestamp}_${random}.jpg`;
  }

  /**
   * Update preview texture based on current mode
   */
  private updatePreviewTexture() {
    if (this.previewImage) {
      if (this.useCompositeTexture && this.compositeTexture) {
        // Show composite texture in preview
        this.previewImage.mainPass.baseTex = this.compositeTexture;
        this.log("Preview updated: showing composite texture");
      } else if (this.cameraTexture) {
        // Show camera texture in preview
        this.previewImage.mainPass.baseTex = this.cameraTexture;
        this.log("Preview updated: showing camera texture");
      }
    }
  }

  /**
   * Switch between camera and composite texture modes
   */
  public setUseCompositeTexture(useComposite: boolean) {
    this.useCompositeTexture = useComposite;
    this.log(`Switched to ${useComposite ? 'composite' : 'camera'} texture mode`);
    this.updatePreviewTexture();

    // Update status to reflect current mode
    const mode = useComposite ? "composite" : "camera";
    this.updateStatus(`Ready - ${mode} mode active`);
  }

  /**
   * Get current capture mode
   */
  public isUsingCompositeTexture(): boolean {
    return this.useCompositeTexture && !!this.compositeTexture;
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
   * Logging helpers
   */
  private log(message: string) {
    if (this.enableDebugLogs) {
      print(`[ImageCaptureUploader] ${message}`);
    }
  }

  private logError(message: string) {
    print(`[ImageCaptureUploader] ERROR: ${message}`);
  }
}