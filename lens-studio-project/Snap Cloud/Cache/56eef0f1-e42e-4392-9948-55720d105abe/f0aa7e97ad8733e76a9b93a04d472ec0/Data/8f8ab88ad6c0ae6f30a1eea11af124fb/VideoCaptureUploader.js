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
 * VideoStreamController - Optimized video streaming class based on RemoteServiceGateway pattern
 * Efficient frame capture and WebSocket streaming for real-time video
 */
class VideoStreamController {
    constructor(sendRateMS = 100, compressionQuality = CompressionQuality.HighQuality, encodingType = EncodingType.Jpg) {
        this.cameraModule = require('LensStudio:CameraModule');
        this.sendRateMS = 100; // 10 FPS default
        this.isRecording = false;
        this.compressionQuality = CompressionQuality.HighQuality;
        this.encodingType = EncodingType.Jpg;
        this.lastRecordedTime = 0;
        this.sendRateMS = sendRateMS;
        this.compressionQuality = compressionQuality;
        this.encodingType = encodingType;
    }
    /**
     * Initialize camera for streaming
     */
    initializeCamera() {
        try {
            const cameraRequest = CameraModule.createCameraRequest();
            cameraRequest.cameraId = CameraModule.CameraId.Default_Color;
            this.cameraTexture = this.cameraModule.requestCamera(cameraRequest);
            this.cameraTextureProvider = this.cameraTexture.control;
            return true;
        }
        catch (error) {
            if (this.onStreamingError) {
                this.onStreamingError(`Camera initialization failed: ${error}`);
            }
            return false;
        }
    }
    /**
     * Start video frame streaming
     */
    startStreaming() {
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
            const currentTime = Date.now(); // Use Date.now() for consistency
            if (this.lastRecordedTime + this.sendRateMS > currentTime) {
                return;
            }
            this.lastRecordedTime = currentTime;
            frameNumber++;
            Base64.encodeTextureAsync(this.cameraTexture, (base64String) => {
                if (base64String.length === 0)
                    return;
                if (this.onEncodedFrame) {
                    this.onEncodedFrame(base64String, frameNumber, currentTime);
                }
            }, () => {
                if (this.onStreamingError) {
                    this.onStreamingError("Error encoding frame");
                }
            }, this.compressionQuality, this.encodingType);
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
    stopStreaming() {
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
    getCameraTexture() {
        return this.cameraTexture;
    }
    /**
     * Check if currently streaming
     */
    isStreaming() {
        return this.isRecording;
    }
    /**
     * Update streaming rate
     */
    setFrameRate(fps) {
        this.sendRateMS = 1000 / fps;
    }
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
            this.batchSize = this.batchSize;
            this.realtimeChannelName = this.realtimeChannelName;
            this.useRealtimeStreaming = this.useRealtimeStreaming;
            // Camera Configuration - using string to avoid enum input issues
            this.cameraIdToUse = CameraModule.CameraId.Default_Color;
            this.imageQuality = this.imageQuality;
            this.captureFrameRate = this.captureFrameRate;
            this.maxRecordingDuration = this.maxRecordingDuration;
            // UI Components
            this.recordButton = this.recordButton;
            this.statusText = this.statusText;
            this.buttonText = this.buttonText;
            this.previewImage = this.previewImage;
            // Debug Configuration
            this.enableDebugLogs = this.enableDebugLogs;
            this.testSingleFrame = this.testSingleFrame;
            // Private State
            this.isRecording = false;
            this.sessionId = "";
            this.frameCount = 0;
            this.recordingStartTime = 0;
            this.uploadQueue = [];
            this.isUploading = false;
            this.isAuthenticated = false;
            this.isRealtimeConnected = false;
        }
        __initialize() {
            super.__initialize();
            // Core Modules
            this.cameraModule = require('LensStudio:CameraModule');
            this.internetModule = require('LensStudio:InternetModule');
            // Supabase Configuration
            this.snapCloudRequirements = this.snapCloudRequirements;
            this.storageBucket = this.storageBucket;
            this.batchSize = this.batchSize;
            this.realtimeChannelName = this.realtimeChannelName;
            this.useRealtimeStreaming = this.useRealtimeStreaming;
            // Camera Configuration - using string to avoid enum input issues
            this.cameraIdToUse = CameraModule.CameraId.Default_Color;
            this.imageQuality = this.imageQuality;
            this.captureFrameRate = this.captureFrameRate;
            this.maxRecordingDuration = this.maxRecordingDuration;
            // UI Components
            this.recordButton = this.recordButton;
            this.statusText = this.statusText;
            this.buttonText = this.buttonText;
            this.previewImage = this.previewImage;
            // Debug Configuration
            this.enableDebugLogs = this.enableDebugLogs;
            this.testSingleFrame = this.testSingleFrame;
            // Private State
            this.isRecording = false;
            this.sessionId = "";
            this.frameCount = 0;
            this.recordingStartTime = 0;
            this.uploadQueue = [];
            this.isUploading = false;
            this.isAuthenticated = false;
            this.isRealtimeConnected = false;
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
            this.updateButtonText();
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
            // Realtime disabled by default for large frame uploads
            // Initialize Supabase Realtime if enabled (not recommended for video frames)
            if (this.useRealtimeStreaming) {
                this.log("Warning: Realtime streaming enabled for large video frames - may cause channel errors");
                this.initializeRealtimeChannel();
            }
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
         * Initialize Supabase Realtime channel for frame streaming
         */
        async initializeRealtimeChannel() {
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
                    }
                    else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                        this.log("Realtime channel closed or error occurred");
                        this.isRealtimeConnected = false;
                        this.updateStatus("Realtime disconnected");
                    }
                });
            }
            catch (error) {
                this.logError(`Failed to initialize Realtime channel: ${error}`);
                this.updateStatus("Realtime initialization failed");
            }
        }
        /**
         * Send message via Supabase Realtime
         */
        sendRealtimeMessage(message) {
            if (this.realtimeChannel && this.isRealtimeConnected) {
                try {
                    this.realtimeChannel.send({
                        type: "broadcast",
                        event: message.event,
                        payload: message.payload
                    });
                }
                catch (error) {
                    this.logError(`Failed to send Realtime message: ${error}`);
                }
            }
        }
        /**
         * Handle session control messages
         */
        handleSessionControl(payload) {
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
        initializeCamera() {
            try {
                this.log("Initializing video stream controller...");
                // Calculate frame rate based on settings
                const frameRateMS = 1000 / this.captureFrameRate;
                // Create video controller with optimized settings
                this.videoController = new VideoStreamController(frameRateMS, CompressionQuality.HighQuality, EncodingType.Jpg);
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
                }
                else {
                    this.logError("Failed to initialize camera in video controller");
                    this.updateStatus("Camera initialization failed");
                }
            }
            catch (error) {
                this.logError(`Failed to initialize video controller: ${error}`);
                this.updateStatus("Video controller initialization failed");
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
            this.updateButtonText();
        }
        /**
         * Capture a single frame for testing using VideoStreamController
         */
        async captureSingleFrame() {
            this.log("Capturing single test frame...");
            this.updateStatus("Capturing frame...");
            try {
                // Ensure video controller is initialized
                if (!this.videoController) {
                    this.logError("Video controller not initialized for single frame capture");
                    this.updateStatus("Camera not ready");
                    return;
                }
                // Generate session ID for this capture
                this.sessionId = this.generateSessionId();
                // Get current frame from the video stream controller
                const currentTexture = this.videoController.getCameraTexture();
                if (!currentTexture) {
                    this.logError("Camera texture not available");
                    this.updateStatus("Camera not ready");
                    return;
                }
                this.log("Frame captured from video stream controller, preparing for upload...");
                // Show in preview
                if (this.previewImage) {
                    this.previewImage.mainPass.baseTex = currentTexture;
                }
                // Convert texture to uploadable data using the same pattern as the streaming
                const frameData = await this.textureToJPEG(currentTexture);
                // Upload frame (WebSocket or REST API)
                const uploadSuccess = await this.uploadFrame(this.sessionId, 0, frameData, Date.now());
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
         * Start continuous frame recording using VideoStreamController
         */
        startRecording() {
            if (!this.videoController) {
                this.logError("Video controller not initialized");
                return;
            }
            this.log("Starting continuous recording...");
            this.sessionId = this.generateSessionId();
            this.frameCount = 0;
            this.recordingStartTime = Date.now();
            this.uploadQueue = [];
            // Update frame rate if needed
            this.videoController.setFrameRate(this.captureFrameRate);
            // Start streaming
            if (this.videoController.startStreaming()) {
                this.isRecording = true;
                this.updateButtonText();
                // Set up max duration timer
                const maxDurationEvent = this.createEvent('DelayedCallbackEvent');
                maxDurationEvent.bind(() => {
                    this.log(`Max recording duration (${this.maxRecordingDuration}s) reached`);
                    this.stopRecording();
                });
                maxDurationEvent.reset(this.maxRecordingDuration);
            }
            else {
                this.logError("Failed to start video streaming");
                this.updateStatus("Failed to start recording");
            }
        }
        /**
         * Handle encoded frame from VideoStreamController
         */
        async handleEncodedFrame(base64String, frameNumber, timestamp) {
            if (!this.isRecording)
                return;
            this.frameCount = frameNumber;
            try {
                // Convert base64 to binary data
                const frameData = this.base64ToUint8Array(base64String);
                // Add to upload queue
                this.uploadQueue.push({
                    frameNumber: frameNumber,
                    data: frameData,
                    timestamp: timestamp
                });
                // Process upload queue
                this.processUploadQueue();
                // Update status
                const duration = Math.floor((timestamp - this.recordingStartTime) / 1000);
                this.updateStatus(`Recording: ${frameNumber} frames (${duration}s)`);
            }
            catch (error) {
                this.logError(`Failed to process frame ${frameNumber}: ${error}`);
            }
        }
        /**
         * Process the upload queue sequentially to avoid overwhelming server
         */
        async processUploadQueue() {
            if (this.isUploading || this.uploadQueue.length === 0)
                return;
            this.isUploading = true;
            // Process frames sequentially to avoid server overload
            while (this.uploadQueue.length > 0) {
                const frame = this.uploadQueue.shift();
                if (!frame)
                    break;
                try {
                    const success = await this.uploadFrame(this.sessionId, frame.frameNumber, frame.data, frame.timestamp);
                    if (success) {
                        this.log(`✅ Frame ${frame.frameNumber} uploaded successfully`);
                    }
                    else {
                        this.logError(`❌ Frame ${frame.frameNumber} upload failed`);
                    }
                }
                catch (error) {
                    this.logError(`Frame ${frame.frameNumber} upload error: ${error}`);
                }
                // Small delay between uploads to prevent server overload
                await this.delay(50);
            }
            this.isUploading = false;
        }
        /**
         * Simple delay helper using DelayedCallbackEvent
         */
        delay(ms) {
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
        async stopRecording() {
            if (!this.isRecording)
                return;
            this.log("Stopping recording...");
            this.isRecording = false;
            // Stop the video stream controller
            if (this.videoController) {
                this.videoController.stopStreaming();
            }
            // Wait for remaining uploads
            this.updateStatus("Finalizing uploads...");
            await this.processUploadQueue();
            // Skip session metadata for now to avoid 404 errors
            // await this.createSessionMetadata();
            const duration = (Date.now() - this.recordingStartTime) / 1000;
            this.log(`Recording complete: ${this.frameCount} frames in ${duration.toFixed(1)}s`);
            this.updateButtonText();
        }
        /**
         * Convert texture to JPEG data using Base64 encoding
         * Uses the built-in Base64.encodeTextureAsync API
         */
        async textureToJPEG(texture) {
            return new Promise((resolve, reject) => {
                try {
                    this.log("Converting texture to JPEG using Base64.encodeTextureAsync...");
                    // Get texture dimensions for logging
                    const width = texture.getWidth();
                    const height = texture.getHeight();
                    this.log(`Texture dimensions: ${width}x${height}`);
                    // Use Base64.encodeTextureAsync to get the real image data
                    Base64.encodeTextureAsync(texture, (encodedString) => {
                        // Success callback
                        this.log(`Successfully encoded texture to Base64 (${encodedString.length} characters)`);
                        this.log(`Base64 preview: ${encodedString.substring(0, 100)}...`);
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
                        // Failure callback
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
        decodeBase64(base64) {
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
         * Upload frame using Storage only (Realtime disabled for large binary data)
         */
        async uploadFrame(sessionId, frameNumber, data, timestamp) {
            // Always use Supabase Storage for large frame data
            // Realtime is disabled due to 180KB+ frame sizes causing channel errors
            return this.uploadFrameToSupabase(sessionId, frameNumber, data, timestamp);
        }
        /**
         * Upload frame via Supabase Realtime
         */
        async uploadFrameViaRealtime(sessionId, frameNumber, data, timestamp) {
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
            }
            catch (error) {
                this.logError(`Failed to stream frame ${frameNumber} via Realtime: ${error}`);
                return false;
            }
        }
        /**
         * Convert Uint8Array to Base64 for Realtime transmission
         */
        uint8ArrayToBase64(uint8Array) {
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
        async uploadFrameToSupabase(sessionId, frameNumber, data, timestamp) {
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
                    }
                    else {
                        this.log(`✅ Frame ${frameNumber} uploaded successfully using Supabase client!`);
                        this.log(`Upload data: ${JSON.stringify(uploadData)}`);
                        // Skip database tracking for now to avoid 404 errors
                        // await this.trackFrameInDatabase(sessionId, frameNumber, fileName, timestamp);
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
         * Update button text based on recording state
         */
        updateButtonText() {
            if (this.buttonText) {
                if (this.isRecording) {
                    this.buttonText.text = "Stop Recording Video";
                }
                else {
                    this.buttonText.text = "Start Recording Video";
                }
            }
        }
        /**
         * Cleanup resources
         */
        cleanup() {
            // Stop video streaming
            if (this.videoController && this.videoController.isStreaming()) {
                this.videoController.stopStreaming();
            }
            // Close Realtime connection
            if (this.realtimeChannel && this.isRealtimeConnected) {
                this.log("Closing Realtime connection...");
                this.supabaseClient.removeChannel(this.realtimeChannel);
                this.isRealtimeConnected = false;
            }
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