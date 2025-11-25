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
exports.VideoStreamingController = void 0;
var __selfType = requireType("./VideoStreamingController");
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
 * VideoStreamingController - Live video streaming to Supabase Realtime for real-time viewing
 * Based on Remote ARsistance pattern - streams frames for live viewing, no storage
 *
 * KEY DIFFERENCE from VideoCaptureUploader:
 * - This STREAMS for live viewing (no file storage)
 * - VideoCaptureUploader UPLOADS for video composition (stores files)
 */
let VideoStreamingController = (() => {
    let _classDecorators = [component];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseScriptComponent;
    var VideoStreamingController = _classThis = class extends _classSuper {
        constructor() {
            super();
            // Core Modules
            this.cameraModule = require('LensStudio:CameraModule');
            this.internetModule = require('LensStudio:InternetModule');
            // Supabase Configuration
            this.snapCloudRequirements = this.snapCloudRequirements;
            this.streamingChannelName = this.streamingChannelName;
            this.streamQuality = this.streamQuality;
            this.streamFPS = this.streamFPS;
            this.resolutionScale = this.resolutionScale;
            // Composite Texture Configuration
            this.useCompositeTexture = this.useCompositeTexture;
            this.compositeTexture = this.compositeTexture;
            // UI Components
            this.streamButton = this.streamButton;
            this.statusText = this.statusText;
            this.buttonText = this.buttonText;
            this.previewImage = this.previewImage;
            // Debug Configuration
            this.enableDebugLogs = this.enableDebugLogs;
            // Private State
            this.isStreaming = false;
            this.streamSessionId = "";
            this.frameCount = 0;
            this.streamStartTime = 0;
            this.lastFrameTime = 0;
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
            this.streamingChannelName = this.streamingChannelName;
            this.streamQuality = this.streamQuality;
            this.streamFPS = this.streamFPS;
            this.resolutionScale = this.resolutionScale;
            // Composite Texture Configuration
            this.useCompositeTexture = this.useCompositeTexture;
            this.compositeTexture = this.compositeTexture;
            // UI Components
            this.streamButton = this.streamButton;
            this.statusText = this.statusText;
            this.buttonText = this.buttonText;
            this.previewImage = this.previewImage;
            // Debug Configuration
            this.enableDebugLogs = this.enableDebugLogs;
            // Private State
            this.isStreaming = false;
            this.streamSessionId = "";
            this.frameCount = 0;
            this.streamStartTime = 0;
            this.lastFrameTime = 0;
            this.isAuthenticated = false;
            this.isRealtimeConnected = false;
        }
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
        async initializeSupabaseAuthentication() {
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
            this.supabaseClient = createClient(supabaseProject.url, supabaseProject.publicToken, options);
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
        async signInUser() {
            this.log("Attempting Snap Cloud authentication for streaming...");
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
                        this.log(`✅ Authenticated for streaming as user: ${this.uid}`);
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
            this.log("=== STREAMING AUTHENTICATION END ===");
        }
        /**
         * Initialize camera for streaming
         */
        initializeCamera() {
            try {
                this.log("Initializing camera for streaming...");
                // Create camera request
                const cameraRequest = CameraModule.createCameraRequest();
                cameraRequest.cameraId = CameraModule.CameraId.Default_Color;
                // Request camera texture
                this.cameraTexture = this.cameraModule.requestCamera(cameraRequest);
                this.cameraTextureProvider = this.cameraTexture.control;
                // Show camera feed in preview (will be overridden if composite texture is used)
                if (this.previewImage && this.cameraTexture) {
                    this.previewImage.mainPass.baseTex = this.cameraTexture;
                }
                this.log("Camera initialized for streaming");
                this.updateStatus("Camera ready for streaming");
            }
            catch (error) {
                this.logError(`Failed to initialize camera for streaming: ${error}`);
                this.updateStatus("Camera initialization failed");
            }
        }
        /**
         * Initialize Supabase Realtime channel for live streaming
         */
        async initializeRealtimeChannel() {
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
                    }
                    else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                        this.log("Streaming channel closed or error occurred");
                        this.isRealtimeConnected = false;
                        this.updateStatus("Streaming channel disconnected");
                    }
                });
            }
            catch (error) {
                this.logError(`Failed to initialize streaming channel: ${error}`);
                this.updateStatus("Streaming channel initialization failed");
            }
        }
        /**
         * Generate and display streaming URL for viewers
         */
        generateStreamUrl() {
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
        handleStreamControl(payload) {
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
        onStreamButtonPressed() {
            if (this.isStreaming) {
                this.stopStreaming();
            }
            else {
                this.startStreaming();
            }
            this.updateButtonText();
        }
        /**
         * Start live streaming
         */
        startStreaming() {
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
        async streamFrame(timestamp) {
            if (!this.isStreaming)
                return;
            this.frameCount++;
            try {
                let textureToStream;
                let textureSource;
                // Choose between composite texture or camera texture
                if (this.useCompositeTexture && this.compositeTexture) {
                    textureToStream = this.compositeTexture;
                    textureSource = "composite";
                }
                else {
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
            }
            catch (error) {
                this.logError(`Failed to stream frame ${this.frameCount}: ${error}`);
            }
        }
        /**
         * Convert texture to base64 for streaming (optimized for real-time)
         */
        async textureToBase64(texture) {
            return new Promise((resolve, reject) => {
                try {
                    // Use optimized compression for real-time streaming
                    const compressionQuality = this.streamQuality > 70 ?
                        CompressionQuality.HighQuality :
                        CompressionQuality.IntermediateQuality;
                    Base64.encodeTextureAsync(texture, (encodedString) => {
                        resolve(encodedString);
                    }, () => {
                        reject(new Error("Base64 encoding failed"));
                    }, compressionQuality, EncodingType.Jpg);
                }
                catch (error) {
                    reject(error);
                }
            });
        }
        /**
         * Stop live streaming
         */
        stopStreaming() {
            if (!this.isStreaming)
                return;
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
        sendStreamMessage(message) {
            if (this.realtimeChannel && this.isRealtimeConnected) {
                try {
                    this.realtimeChannel.send({
                        type: "broadcast",
                        event: message.event,
                        payload: message.payload
                    });
                }
                catch (error) {
                    this.logError(`Failed to send stream message: ${error}`);
                }
            }
        }
        /**
         * Generate unique session ID
         */
        generateSessionId() {
            const timestamp = Date.now();
            const random = Math.random().toString(36).substring(2, 9);
            return `stream_${timestamp}_${random}`;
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
         * Update button text based on streaming state
         */
        updateButtonText() {
            if (this.buttonText) {
                if (this.isStreaming) {
                    this.buttonText.text = "Stop Live Stream";
                }
                else {
                    this.buttonText.text = "Start Live Stream";
                }
            }
        }
        /**
         * Update preview to show what will be streamed
         */
        updatePreview() {
            if (this.previewImage) {
                if (this.useCompositeTexture && this.compositeTexture) {
                    this.previewImage.mainPass.baseTex = this.compositeTexture;
                    this.log("Preview updated to show composite texture");
                }
                else if (this.cameraTexture) {
                    this.previewImage.mainPass.baseTex = this.cameraTexture;
                    this.log("Preview updated to show camera texture");
                }
            }
        }
        /**
         * Cleanup resources
         */
        cleanup() {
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
        log(message) {
            if (this.enableDebugLogs) {
                print(`[VideoStreamingController] ${message}`);
            }
        }
        logError(message) {
            print(`[VideoStreamingController] ERROR: ${message}`);
        }
    };
    __setFunctionName(_classThis, "VideoStreamingController");
    (() => {
        const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        VideoStreamingController = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return VideoStreamingController = _classThis;
})();
exports.VideoStreamingController = VideoStreamingController;
//# sourceMappingURL=VideoStreamingController.js.map