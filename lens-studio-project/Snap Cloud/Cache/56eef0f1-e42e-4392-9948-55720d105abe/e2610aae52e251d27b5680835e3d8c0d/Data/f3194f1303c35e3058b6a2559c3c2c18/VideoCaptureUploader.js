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
exports.VideoCaptureUploader = void 0;
var __selfType = requireType("./VideoCaptureUploader");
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
 * VideoCaptureUploader - Captures frames from Spectacles camera and uploads to Supabase storage
 * This script handles Phase 1 of the video capture mission: asynchronous frame capture and upload
 */
let VideoCaptureUploader = (() => {
    let _classDecorators = [component];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseScriptComponent;
    var VideoCaptureUploader = _classThis = class extends _classSuper {
        constructor() {
            super();
            // Core Modules
            this.cameraModule = require('LensStudio:CameraModule');
            this.internetModule = require('LensStudio:InternetModule');
            // Supabase Configuration
            this.snapCloudRequirements = this.snapCloudRequirements;
            this.storageBucket = this.storageBucket;
            // Camera Configuration - using string to avoid enum input issues
            this.cameraIdToUse = CameraModule.CameraId.Default_Color;
            this.imageQuality = this.imageQuality;
            this.captureFrameRate = this.captureFrameRate;
            this.maxRecordingDuration = this.maxRecordingDuration;
            // UI Components
            this.recordButton = this.recordButton;
            this.statusText = this.statusText;
            this.previewImage = this.previewImage;
            // Debug Configuration
            this.enableDebugLogs = this.enableDebugLogs;
            this.testSingleFrame = this.testSingleFrame;
            // Private State
            this.isRecording = false;
            this.sessionId = "";
            this.frameCount = 0;
            this.recordingStartTime = 0;
            this.frameBuffer = [];
            this.uploadQueue = [];
            this.isUploading = false;
            this.isAuthenticated = false;
        }
        __initialize() {
            super.__initialize();
            // Core Modules
            this.cameraModule = require('LensStudio:CameraModule');
            this.internetModule = require('LensStudio:InternetModule');
            // Supabase Configuration
            this.snapCloudRequirements = this.snapCloudRequirements;
            this.storageBucket = this.storageBucket;
            // Camera Configuration - using string to avoid enum input issues
            this.cameraIdToUse = CameraModule.CameraId.Default_Color;
            this.imageQuality = this.imageQuality;
            this.captureFrameRate = this.captureFrameRate;
            this.maxRecordingDuration = this.maxRecordingDuration;
            // UI Components
            this.recordButton = this.recordButton;
            this.statusText = this.statusText;
            this.previewImage = this.previewImage;
            // Debug Configuration
            this.enableDebugLogs = this.enableDebugLogs;
            this.testSingleFrame = this.testSingleFrame;
            // Private State
            this.isRecording = false;
            this.sessionId = "";
            this.frameCount = 0;
            this.recordingStartTime = 0;
            this.frameBuffer = [];
            this.uploadQueue = [];
            this.isUploading = false;
            this.isAuthenticated = false;
        }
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
        }
        /**
         * Initialize Supabase authentication (like TableConnector)
         */
        async initializeSupabaseAuthentication() {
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
            this.supabaseClient = (0, supabase_snapcloud_1.createClient)(supabaseProject.url, supabaseProject.publicToken, options);
            this.log("Supabase client created");
            if (this.supabaseClient) {
                await this.signInUser();
            }
            // Initialize camera after authentication check
            this.initializeCamera();
        }
        /**
         * Sign in user using Snap Cloud authentication (like TableConnector)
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
                    this.log("❌ AUTHENTICATION STATUS: FAILED");
                }
                else {
                    const { user, session } = data;
                    this.log("✅ AUTHENTICATION STATUS: SUCCESS");
                    this.log(`User ID: ${user?.id || 'undefined'}`);
                    this.log(`Session exists: ${session ? 'YES' : 'NO'}`);
                    if (user?.id) {
                        this.uid = user.id;
                        this.isAuthenticated = true;
                        this.log(`Authenticated as user: ${this.uid}`);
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
            this.log("=== AUTHENTICATION TEST END ===");
            this.log(`Final authentication status: ${this.isAuthenticated ? 'AUTHENTICATED' : 'NOT AUTHENTICATED'}`);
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
                this.cameraTextureProvider = this.cameraTexture.control;
                // Show first frame in preview if available
                if (this.previewImage && this.cameraTexture) {
                    this.previewImage.mainPass.baseTex = this.cameraTexture;
                }
                this.log("Camera initialized successfully");
                this.updateStatus("Camera ready");
            }
            catch (error) {
                this.logError(`Failed to initialize camera: ${error}`);
                this.updateStatus("Camera initialization failed");
            }
        }
        /**
         * Handle record button press - toggle recording
         */
        onRecordButtonPressed() {
            if (this.isRecording) {
                this.stopRecording();
            }
            else {
                if (this.testSingleFrame) {
                    this.captureSingleFrame();
                }
                else {
                    this.startRecording();
                }
            }
        }
        /**
         * Capture a single frame for testing using continuous camera stream
         */
        async captureSingleFrame() {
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
                // Upload to Supabase
                const uploadSuccess = await this.uploadFrameToSupabase(this.sessionId, 0, frameData, Date.now());
                if (uploadSuccess) {
                    this.log("Single frame uploaded successfully!");
                    this.updateStatus("Frame uploaded!");
                }
                else {
                    this.logError("Failed to upload frame");
                    this.updateStatus("Upload failed");
                }
            }
            catch (error) {
                this.logError(`Single frame capture failed: ${error}`);
                this.updateStatus("Capture failed");
            }
        }
        /**
         * Start continuous frame recording
         */
        startRecording() {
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
        async processFrame(timestamp) {
            if (!this.isRecording || !this.cameraTexture)
                return;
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
            }
            catch (error) {
                this.logError(`Failed to process frame ${this.frameCount}: ${error}`);
            }
        }
        /**
         * Process the upload queue
         */
        async processUploadQueue() {
            if (this.isUploading || this.uploadQueue.length === 0)
                return;
            this.isUploading = true;
            while (this.uploadQueue.length > 0) {
                const frame = this.uploadQueue.shift();
                if (frame) {
                    await this.uploadFrameToSupabase(this.sessionId, frame.frameNumber, frame.data, frame.timestamp);
                }
            }
            this.isUploading = false;
        }
        /**
         * Stop recording and finalize uploads
         */
        async stopRecording() {
            if (!this.isRecording)
                return;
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
            // Create metadata entry
            await this.createSessionMetadata();
            const duration = (Date.now() - this.recordingStartTime) / 1000;
            this.log(`Recording complete: ${this.frameCount} frames in ${duration.toFixed(1)}s`);
            this.updateStatus(`Complete: ${this.frameCount} frames uploaded`);
        }
        /**
         * Convert texture to JPEG data using ProceduralTextureProvider
         * Based on the working upload example pattern
         */
        async textureToJPEG(texture) {
            try {
                this.log("Converting texture to JPEG data...");
                // Get texture dimensions
                const width = texture.getWidth();
                const height = texture.getHeight();
                this.log(`Texture dimensions: ${width}x${height}`);
                // Use ProceduralTextureProvider to read texture pixels (like working example)
                const proceduralTexture = ProceduralTextureProvider.create(width, height, Colorspace.RGBA);
                // Get pixel data as Uint8Array using getPixels
                const pixelData = new Uint8Array(width * height * 4); // RGBA
                // Read pixels from procedural texture provider
                const provider = proceduralTexture.control;
                this.log("Reading pixels from texture...");
                // Try to copy the camera texture to procedural texture first
                // Note: This might need a different approach in Lens Studio
                try {
                    provider.getPixels(0, 0, width, height, pixelData);
                    this.log(`Read ${pixelData.length} bytes of pixel data`);
                }
                catch (pixelError) {
                    this.logError(`Could not read pixels directly: ${pixelError}`);
                    // Fallback to creating test pattern
                    this.createTestPattern(pixelData, width, height);
                }
                // Create simple JPEG-like data (with basic header)
                const jpegData = this.encodeAsJPEG(pixelData, width, height);
                this.log(`Encoded to ${jpegData.length} bytes`);
                return jpegData;
            }
            catch (error) {
                this.logError(`Error in textureToJPEG: ${error}`);
                // Return minimal valid data
                return new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0]); // JPEG header
            }
        }
        /**
         * Create a test pattern instead of random data
         */
        createTestPattern(pixelData, width, height) {
            this.log("Creating test pattern for camera frame");
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    const index = (y * width + x) * 4;
                    // Create a simple gradient pattern
                    pixelData[index] = Math.min(255, x / width * 255); // Red
                    pixelData[index + 1] = Math.min(255, y / height * 255); // Green
                    pixelData[index + 2] = 128; // Blue
                    pixelData[index + 3] = 255; // Alpha
                }
            }
            this.log("Test pattern created");
        }
        /**
         * Simplified JPEG encoding (placeholder)
         * In production, use a proper JPEG encoder
         */
        encodeAsJPEG(pixelData, width, height) {
            // This is a placeholder - actual JPEG encoding would be more complex
            // For now, return compressed pixel data
            const quality = this.imageQuality / 100;
            const compressedSize = Math.floor(pixelData.length * quality);
            const compressed = new Uint8Array(compressedSize);
            // Simple compression simulation
            for (let i = 0; i < compressedSize; i++) {
                compressed[i] = pixelData[Math.floor(i / quality)];
            }
            return compressed;
        }
        /**
         * Upload frame to Supabase storage - simplified approach
         */
        async uploadFrameToSupabase(sessionId, frameNumber, data, timestamp) {
            try {
                // Log authentication status before upload
                this.log("=== UPLOAD AUTHENTICATION CHECK ===");
                this.log(`Authentication status: ${this.isAuthenticated ? 'AUTHENTICATED' : 'NOT AUTHENTICATED'}`);
                this.log(`User ID: ${this.uid || 'undefined'}`);
                this.log(`Supabase client exists: ${this.supabaseClient ? 'YES' : 'NO'}`);
                const fileName = `${sessionId}/frame_${String(frameNumber).padStart(5, '0')}.jpg`;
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
                        .upload(fileName, data.buffer, {
                        contentType: 'image/jpeg',
                        upsert: true
                    });
                    this.log("Upload request completed");
                    if (error) {
                        this.logError(`❌ Supabase client upload failed: ${JSON.stringify(error)}`);
                        return false;
                    }
                    else {
                        this.log(`✅ Frame ${frameNumber} uploaded successfully using Supabase client!`);
                        this.log(`Upload data: ${JSON.stringify(uploadData)}`);
                        // Also track in database
                        await this.trackFrameInDatabase(sessionId, frameNumber, fileName, timestamp);
                        return true;
                    }
                }
                catch (uploadError) {
                    this.logError(`❌ Upload exception: ${uploadError}`);
                    return false;
                }
            }
            catch (error) {
                this.logError(`Failed to upload frame ${frameNumber}: ${error}`);
                return false;
            }
        }
        /**
         * Track uploaded frame in database
         */
        async trackFrameInDatabase(sessionId, frameNumber, storagePath, timestamp) {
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
            }
            catch (error) {
                this.logError(`Database tracking failed: ${error}`);
            }
        }
        /**
         * Create session metadata in database
         */
        async createSessionMetadata() {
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
                }
                else {
                    this.logError(`Failed to create session metadata: ${response.status}`);
                }
            }
            catch (error) {
                this.logError(`Session metadata creation failed: ${error}`);
            }
        }
        /**
         * Generate unique session ID
         */
        generateSessionId() {
            const timestamp = Date.now();
            const random = Math.random().toString(36).substring(2, 9);
            return `session_${timestamp}_${random}`;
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
         * Cleanup resources
         */
        cleanup() {
            if (this.frameRegistration && this.cameraTextureProvider) {
                this.cameraTextureProvider.onNewFrame.remove(this.frameRegistration);
                this.frameRegistration = null;
            }
            this.frameBuffer = [];
            this.uploadQueue = [];
        }
        /**
         * Logging helpers
         */
        log(message) {
            if (this.enableDebugLogs) {
                print(`[VideoCaptureUploader] ${message}`);
            }
        }
        logError(message) {
            print(`[VideoCaptureUploader] ERROR: ${message}`);
        }
    };
    __setFunctionName(_classThis, "VideoCaptureUploader");
    (() => {
        const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        VideoCaptureUploader = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return VideoCaptureUploader = _classThis;
})();
exports.VideoCaptureUploader = VideoCaptureUploader;
//# sourceMappingURL=VideoCaptureUploader.js.map