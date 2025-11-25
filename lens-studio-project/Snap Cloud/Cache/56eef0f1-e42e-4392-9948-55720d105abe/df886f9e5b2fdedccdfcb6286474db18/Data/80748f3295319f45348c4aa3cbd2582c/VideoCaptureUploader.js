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
            // Initialize camera on start
            this.createEvent("OnStartEvent").bind(() => {
                this.initializeCamera();
            });
            // Cleanup on destroy
            this.createEvent("OnDestroyEvent").bind(() => {
                this.cleanup();
            });
            this.updateStatus("Ready to record");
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
         * Convert texture to JPEG data
         * Note: This is a simplified implementation - actual texture to JPEG conversion
         * would require proper pixel reading and encoding
         */
        async textureToJPEG(texture) {
            // Get texture dimensions
            const width = texture.getWidth();
            const height = texture.getHeight();
            // Allocate buffer for RGBA pixels
            const pixelCount = width * height * 4; // RGBA
            const pixelData = new Uint8Array(pixelCount);
            // Note: Direct pixel access from texture is complex in Lens Studio
            // For now, we'll create a placeholder data structure
            // In production, you'd need to render texture to a RenderTarget and read from there
            for (let i = 0; i < pixelData.length; i++) {
                pixelData[i] = Math.floor(Math.random() * 255); // Placeholder data
            }
            // For now, we'll create a simple placeholder JPEG header
            // In production, you'd use a proper JPEG encoder library
            const jpegData = this.encodeAsJPEG(pixelData, width, height);
            return jpegData;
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
         * Upload frame to Supabase storage using correct API format
         */
        async uploadFrameToSupabase(sessionId, frameNumber, data, timestamp) {
            try {
                const fileName = `${sessionId}/frames/frame_${String(frameNumber).padStart(5, '0')}.jpg`;
                // Correct Supabase storage upload URL format (simpler path)
                const uploadUrl = `${this.snapCloudRequirements.getSupabaseUrl()}/storage/v1/object/${this.storageBucket}/${fileName}`;
                this.log(`Uploading frame ${frameNumber} to ${fileName}`);
                this.log(`Upload URL: ${uploadUrl}`);
                // Create proper multipart form data as per Supabase docs
                // Note: In Lens Studio, we need to format this manually since FormData might not be available
                const boundary = `----formdata-boundary-${Date.now()}`;
                // Create multipart body manually
                const textEncoder = new TextEncoder();
                const newline = textEncoder.encode('\r\n');
                const boundaryBytes = textEncoder.encode(`--${boundary}`);
                const finalBoundaryBytes = textEncoder.encode(`--${boundary}--`);
                // Form field for file
                const fileHeader = textEncoder.encode(`Content-Disposition: form-data; name="file"; filename="${fileName}"\r\n` +
                    `Content-Type: image/jpeg\r\n\r\n`);
                // Combine all parts
                const totalLength = boundaryBytes.length + newline.length +
                    fileHeader.length + data.length + newline.length +
                    finalBoundaryBytes.length + newline.length;
                const formBody = new Uint8Array(totalLength);
                let offset = 0;
                // Add boundary
                formBody.set(boundaryBytes, offset);
                offset += boundaryBytes.length;
                formBody.set(newline, offset);
                offset += newline.length;
                // Add file header
                formBody.set(fileHeader, offset);
                offset += fileHeader.length;
                // Add file data
                formBody.set(data, offset);
                offset += data.length;
                formBody.set(newline, offset);
                offset += newline.length;
                // Add final boundary
                formBody.set(finalBoundaryBytes, offset);
                offset += finalBoundaryBytes.length;
                formBody.set(newline, offset);
                // Upload with correct headers
                const response = await this.internetModule.fetch(uploadUrl, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${this.snapCloudRequirements.getSupabasePublicToken()}`,
                        'apikey': this.snapCloudRequirements.getSupabasePublicToken(),
                        'Content-Type': `multipart/form-data; boundary=${boundary}`,
                        'x-upsert': 'true'
                    },
                    body: formBody
                });
                if (response.status === 200 || response.status === 201) {
                    this.log(`Frame ${frameNumber} uploaded successfully`);
                    // Also track in database
                    await this.trackFrameInDatabase(sessionId, frameNumber, fileName, timestamp);
                    return true;
                }
                else {
                    // Get response text for better error info
                    try {
                        const responseText = await response.text();
                        this.logError(`Upload failed with status ${response.status}: ${responseText}`);
                    }
                    catch {
                        this.logError(`Upload failed with status ${response.status}`);
                    }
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