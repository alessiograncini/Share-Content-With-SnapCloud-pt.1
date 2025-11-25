"use strict";
var __esDecorate = (this && this.__esDecorate) || function (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
    function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
    var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
    var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
    var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
    var _, done = false;
    for (var i = decorators.length - 1; i >= 0; i--) {
        var context = {};
        for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
        for (var p in contextIn.access) context.access[p] = contextIn.access[p];
        context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
        var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
        if (kind === "accessor") {
            if (result === void 0) continue;
            if (result === null || typeof result !== "object") throw new TypeError("Object expected");
            if (_ = accept(result.get)) descriptor.get = _;
            if (_ = accept(result.set)) descriptor.set = _;
            if (_ = accept(result.init)) initializers.unshift(_);
        }
        else if (_ = accept(result)) {
            if (kind === "field") initializers.unshift(_);
            else descriptor[key] = _;
        }
    }
    if (target) Object.defineProperty(target, contextIn.name, descriptor);
    done = true;
};
var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
var __setFunctionName = (this && this.__setFunctionName) || function (f, name, prefix) {
    if (typeof name === "symbol") name = name.description ? "[".concat(name.description, "]") : "";
    return Object.defineProperty(f, "name", { configurable: true, value: prefix ? "".concat(prefix, " ", name) : name });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ImageCaptureUploader = void 0;
var __selfType = requireType("./ImageCaptureUploader");
function component(target) {
    target.getTypeName = function () { return __selfType; };
    if (target.prototype.hasOwnProperty("getTypeName"))
        return;
    Object.defineProperty(target.prototype, "getTypeName", {
        value: function () { return __selfType; },
        configurable: true,
        writable: true
    });
}
const supabase_snapcloud_1 = require("SupabaseClient.lspkg/supabase-snapcloud");
/**
 * ImageCaptureUploader - Simple single image capture and upload to Supabase
 * Handles one-shot image capture from Spectacles camera
 */
let ImageCaptureUploader = (() => {
    let _classDecorators = [component];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseScriptComponent;
    var ImageCaptureUploader = _classThis = class extends _classSuper {
        constructor() {
            super();
            // Core Modules
            this.cameraModule = require('LensStudio:CameraModule');
            // Supabase Configuration
            this.snapCloudRequirements = this.snapCloudRequirements;
            this.storageBucket = this.storageBucket;
            // Camera Configuration
            this.cameraIdToUse = CameraModule.CameraId.Default_Color;
            this.imageQuality = this.imageQuality;
            // Composite Image Configuration
            this.useCompositeTexture = this.useCompositeTexture;
            this.compositeTexture = this.compositeTexture;
            // UI Components
            this.captureButton = this.captureButton;
            this.stillCaptureButton = this.stillCaptureButton;
            this.statusText = this.statusText;
            this.previewImage = this.previewImage;
            // Debug Configuration
            this.enableDebugLogs = this.enableDebugLogs;
            this.isCapturing = false;
            this.isAuthenticated = false;
        }
        __initialize() {
            super.__initialize();
            // Core Modules
            this.cameraModule = require('LensStudio:CameraModule');
            // Supabase Configuration
            this.snapCloudRequirements = this.snapCloudRequirements;
            this.storageBucket = this.storageBucket;
            // Camera Configuration
            this.cameraIdToUse = CameraModule.CameraId.Default_Color;
            this.imageQuality = this.imageQuality;
            // Composite Image Configuration
            this.useCompositeTexture = this.useCompositeTexture;
            this.compositeTexture = this.compositeTexture;
            // UI Components
            this.captureButton = this.captureButton;
            this.stillCaptureButton = this.stillCaptureButton;
            this.statusText = this.statusText;
            this.previewImage = this.previewImage;
            // Debug Configuration
            this.enableDebugLogs = this.enableDebugLogs;
            this.isCapturing = false;
            this.isAuthenticated = false;
        }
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
        async initializeSupabaseAuthentication() {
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
            this.supabaseClient = (0, supabase_snapcloud_1.createClient)(supabaseProject.url, supabaseProject.publicToken, options);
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
        async signInUser() {
            this.log("Attempting Snap Cloud authentication...");
            try {
                const { data, error } = await this.supabaseClient.auth.signInWithIdToken({
                    provider: 'snapchat',
                    token: '',
                });
                if (error) {
                    this.logError("Sign in error: " + JSON.stringify(error));
                    this.isAuthenticated = false;
                }
                else {
                    const { user } = data;
                    if (user?.id) {
                        this.uid = user.id;
                        this.isAuthenticated = true;
                        this.log(`✅ Authenticated as user: ${this.uid}`);
                    }
                    else {
                        this.logError("User ID not found in authentication response");
                        this.isAuthenticated = false;
                    }
                }
            }
            catch (error) {
                this.logError(`Authentication exception: ${error}`);
                this.isAuthenticated = false;
            }
            this.log("=== AUTHENTICATION END ===");
        }
        /**
         * Initialize camera request and texture
         */
        initializeCamera() {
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
            }
            catch (error) {
                this.logError(`Failed to initialize camera: ${error}`);
                this.updateStatus("Camera initialization failed");
            }
        }
        /**
         * Handle capture button press (texture-based)
         */
        onCaptureButtonPressed() {
            if (this.isCapturing) {
                this.log("Capture already in progress, ignoring button press");
                return;
            }
            this.captureImage();
        }
        /**
         * Handle still capture button press (Camera Module API)
         */
        onStillCaptureButtonPressed() {
            if (this.isCapturing) {
                this.log("Capture already in progress, ignoring button press");
                return;
            }
            this.captureStillImage();
        }
        /**
         * Capture a single image and upload
         */
        async captureImage() {
            this.log("Starting image capture...");
            this.isCapturing = true;
            this.updateStatus("Capturing...");
            try {
                // Determine which texture to use
                let textureToCapture;
                if (this.useCompositeTexture && this.compositeTexture) {
                    // Use the pre-composed texture (AR content included)
                    textureToCapture = this.compositeTexture;
                    this.log("Using composite texture (AR content included)");
                    this.updateStatus("Capturing composite image...");
                }
                else {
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
                }
                else {
                    this.logError("Failed to upload image");
                    this.updateStatus("Upload failed");
                }
            }
            catch (error) {
                this.logError(`Image capture failed: ${error}`);
                this.updateStatus("Capture failed");
            }
            finally {
                this.isCapturing = false;
            }
        }
        /**
         * Capture high-quality still image using Camera Module API
         */
        async captureStillImage() {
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
                // Configure the image request with basic settings
                this.log("Configuring image request...");
                // Try setting resolution if available
                try {
                    imageRequest.resolution = new vec2(1920, 1080); // Try a common resolution
                    this.log("Set resolution to 1920x1080");
                }
                catch (resError) {
                    this.log(`Warning: Could not set resolution: ${resError}`);
                }
                // Try setting crop if available
                try {
                    // Create a full frame crop (0,0 to 1,1)
                    const fullFrameCrop = Rect.create(0, 0, 1, 1); // Full frame
                    imageRequest.crop = fullFrameCrop;
                    this.log("Set crop to full frame");
                }
                catch (cropError) {
                    this.log(`Warning: Could not set crop: ${cropError}`);
                }
                this.log("Requesting still image from Camera Module...");
                // Request the high-quality still image
                const imageFrame = await this.cameraModule.requestImage(imageRequest);
                this.log(`Still image captured successfully`);
                // Get the texture from the image frame
                const stillTexture = imageFrame.texture;
                if (!stillTexture) {
                    throw new Error("Received null texture from image frame");
                }
                this.log(`Still texture dimensions: ${stillTexture.getWidth()}x${stillTexture.getHeight()}`);
                // Show in preview if available
                if (this.previewImage && stillTexture) {
                    this.previewImage.mainPass.baseTex = stillTexture;
                }
                // Convert texture to JPEG data
                const imageData = await this.textureToJPEG(stillTexture);
                // Generate filename for still image
                const fileName = this.generateStillImageFileName();
                // Upload to Supabase
                const uploadSuccess = await this.uploadImageToSupabase(fileName, imageData);
                if (uploadSuccess) {
                    this.log("High-quality still image captured and uploaded successfully!");
                    this.updateStatus("Still image uploaded!");
                }
                else {
                    this.logError("Failed to upload still image");
                    this.updateStatus("Still upload failed");
                }
            }
            catch (error) {
                this.logError(`Still image capture failed: ${error}`);
                // Provide more helpful error messages
                const errorStr = error.toString();
                if (errorStr.includes("not supported")) {
                    this.updateStatus("Still capture not supported - check permissions");
                    this.log("HINT: Still image capture might require extended permissions or device capabilities");
                    this.log("HINT: Try using the regular capture button instead");
                }
                else if (errorStr.includes("requirements")) {
                    this.updateStatus("Requirements not met for still capture");
                    this.log("HINT: Check if lens has proper camera permissions");
                }
                else {
                    this.updateStatus("Still capture failed");
                }
            }
            finally {
                this.isCapturing = false;
            }
        }
        /**
         * Convert texture to JPEG data using Base64 encoding
         */
        async textureToJPEG(texture) {
            return new Promise((resolve, reject) => {
                try {
                    this.log("Converting texture to JPEG using Base64.encodeTextureAsync...");
                    const width = texture.getWidth();
                    const height = texture.getHeight();
                    this.log(`Texture dimensions: ${width}x${height}`);
                    // Use Base64.encodeTextureAsync to get the real image data
                    Base64.encodeTextureAsync(texture, (encodedString) => {
                        this.log(`Successfully encoded texture to Base64 (${encodedString.length} characters)`);
                        try {
                            // Convert base64 string to Uint8Array
                            const binaryData = this.base64ToUint8Array(encodedString);
                            this.log(`Converted to ${binaryData.length} bytes of binary data`);
                            resolve(binaryData);
                        }
                        catch (conversionError) {
                            this.logError(`Failed to convert Base64 to Uint8Array: ${conversionError}`);
                            reject(conversionError);
                        }
                    }, () => {
                        this.logError("Base64.encodeTextureAsync failed");
                        reject(new Error("Base64 encoding failed"));
                    }, CompressionQuality.HighQuality, EncodingType.Jpg);
                }
                catch (error) {
                    this.logError(`Error in textureToJPEG: ${error}`);
                    reject(error);
                }
            });
        }
        /**
         * Convert Base64 string to Uint8Array for binary upload
         */
        base64ToUint8Array(base64String) {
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
        decodeBase64(base64) {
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
        async uploadImageToSupabase(fileName, data) {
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
                }
                else {
                    this.log(`✅ Image uploaded successfully!`);
                    this.log(`Upload data: ${JSON.stringify(uploadData)}`);
                    return true;
                }
            }
            catch (error) {
                this.logError(`Failed to upload image: ${error}`);
                return false;
            }
        }
        /**
         * Generate unique image filename (texture-based capture)
         */
        generateImageFileName() {
            const timestamp = Date.now();
            const random = Math.random().toString(36).substring(2, 9);
            const prefix = this.useCompositeTexture ? "composite" : "camera";
            return `images/${prefix}_image_${timestamp}_${random}.jpg`;
        }
        /**
         * Generate unique filename for still image capture
         */
        generateStillImageFileName() {
            const timestamp = Date.now();
            const random = Math.random().toString(36).substring(2, 9);
            return `images/still_image_${timestamp}_${random}.jpg`;
        }
        /**
         * Update preview texture based on current mode
         */
        updatePreviewTexture() {
            if (this.previewImage) {
                if (this.useCompositeTexture && this.compositeTexture) {
                    // Show composite texture in preview
                    this.previewImage.mainPass.baseTex = this.compositeTexture;
                    this.log("Preview updated: showing composite texture");
                }
                else if (this.cameraTexture) {
                    // Show camera texture in preview
                    this.previewImage.mainPass.baseTex = this.cameraTexture;
                    this.log("Preview updated: showing camera texture");
                }
            }
        }
        /**
         * Switch between camera and composite texture modes
         */
        setUseCompositeTexture(useComposite) {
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
        isUsingCompositeTexture() {
            return this.useCompositeTexture && !!this.compositeTexture;
        }
        /**
         * Update status text
         */
        updateStatus(message) {
            if (this.statusText) {
                this.statusText.text = message;
            }
            this.log(`Status: ${message}`);
        }
        /**
         * Logging helpers
         */
        log(message) {
            if (this.enableDebugLogs) {
                print(`[ImageCaptureUploader] ${message}`);
            }
        }
        logError(message) {
            print(`[ImageCaptureUploader] ERROR: ${message}`);
        }
    };
    __setFunctionName(_classThis, "ImageCaptureUploader");
    (() => {
        const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        ImageCaptureUploader = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return ImageCaptureUploader = _classThis;
})();
exports.ImageCaptureUploader = ImageCaptureUploader;
//# sourceMappingURL=ImageCaptureUploader.js.map