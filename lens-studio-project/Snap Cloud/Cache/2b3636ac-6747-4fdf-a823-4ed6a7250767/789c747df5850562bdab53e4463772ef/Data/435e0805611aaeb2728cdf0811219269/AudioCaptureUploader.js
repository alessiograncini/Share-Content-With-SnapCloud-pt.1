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
exports.AudioCaptureUploader = void 0;
var __selfType = requireType("./AudioCaptureUploader");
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
 * AudioCaptureUploader - Captures audio from Spectacles microphone and streams via WebSocket
 * Handles real-time audio streaming for video synchronization
 */
let AudioCaptureUploader = (() => {
    let _classDecorators = [component];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseScriptComponent;
    var AudioCaptureUploader = _classThis = class extends _classSuper {
        constructor() {
            super();
            // Core Modules
            this.internetModule = require('LensStudio:InternetModule');
            // Supabase Configuration
            this.snapCloudRequirements = this.snapCloudRequirements;
            this.storageBucket = this.storageBucket;
            this.realtimeChannelName = this.realtimeChannelName;
            this.useRealtimeStreaming = this.useRealtimeStreaming;
            // Audio Configuration
            this.microphoneAsset = this.microphoneAsset;
            this.sampleRate = this.sampleRate;
            this.chunkDurationMs = this.chunkDurationMs;
            // UI Components
            this.recordButton = this.recordButton;
            this.statusText = this.statusText;
            this.buttonText = this.buttonText;
            // Debug Configuration
            this.enableDebugLogs = this.enableDebugLogs;
            this.testSingleChunk = this.testSingleChunk;
            // Private State
            this.isRecording = false;
            this.sessionId = "";
            this.chunkCount = 0;
            this.recordingStartTime = 0;
            this.recordedAudioFrames = [];
            this.numberOfSamples = 0;
            this.recordingDuration = 0;
            this.isRealtimeConnected = false;
            this.isAuthenticated = false;
        }
        __initialize() {
            super.__initialize();
            // Core Modules
            this.internetModule = require('LensStudio:InternetModule');
            // Supabase Configuration
            this.snapCloudRequirements = this.snapCloudRequirements;
            this.storageBucket = this.storageBucket;
            this.realtimeChannelName = this.realtimeChannelName;
            this.useRealtimeStreaming = this.useRealtimeStreaming;
            // Audio Configuration
            this.microphoneAsset = this.microphoneAsset;
            this.sampleRate = this.sampleRate;
            this.chunkDurationMs = this.chunkDurationMs;
            // UI Components
            this.recordButton = this.recordButton;
            this.statusText = this.statusText;
            this.buttonText = this.buttonText;
            // Debug Configuration
            this.enableDebugLogs = this.enableDebugLogs;
            this.testSingleChunk = this.testSingleChunk;
            // Private State
            this.isRecording = false;
            this.sessionId = "";
            this.chunkCount = 0;
            this.recordingStartTime = 0;
            this.recordedAudioFrames = [];
            this.numberOfSamples = 0;
            this.recordingDuration = 0;
            this.isRealtimeConnected = false;
            this.isAuthenticated = false;
        }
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
        async initializeSupabaseAuthentication() {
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
            this.supabaseClient = (0, supabase_snapcloud_1.createClient)(supabaseProject.url, supabaseProject.publicToken, options);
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
            this.log("=== AUDIO AUTHENTICATION END ===");
        }
        /**
         * Initialize Supabase Realtime channel for audio streaming
         */
        async initializeRealtimeChannel() {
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
                    }
                    else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                        this.log("Audio Realtime channel closed or error occurred");
                        this.isRealtimeConnected = false;
                        this.updateStatus("Audio Realtime disconnected");
                    }
                });
            }
            catch (error) {
                this.logError(`Failed to initialize Audio Realtime channel: ${error}`);
                this.updateStatus("Audio Realtime initialization failed");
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
                    this.logError(`Failed to send Audio Realtime message: ${error}`);
                }
            }
        }
        /**
         * Handle audio control messages
         */
        handleAudioControl(payload) {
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
        initializeAudio() {
            try {
                this.log("Initializing audio recording...");
                // Initialize microphone control and set sample rate
                this.microphoneControl = this.microphoneAsset.control;
                this.microphoneControl.sampleRate = this.sampleRate;
                // Create audio update event for recording
                this.recordAudioUpdateEvent = this.createEvent("UpdateEvent");
                this.recordAudioUpdateEvent.bind(() => {
                    this.onRecordAudio();
                });
                this.recordAudioUpdateEvent.enabled = false;
                this.log("Audio recording initialized successfully");
                this.updateStatus("Audio ready - tap to record");
            }
            catch (error) {
                this.logError(`Failed to initialize audio: ${error}`);
                this.updateStatus("Audio initialization failed");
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
                if (this.testSingleChunk) {
                    this.captureAudioChunk();
                }
                else {
                    this.startRecording();
                }
            }
            this.updateButtonText();
        }
        /**
         * Capture a single audio chunk for testing
         */
        async captureAudioChunk() {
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
            }
            catch (error) {
                this.logError(`Single audio chunk capture failed: ${error}`);
                this.updateStatus("Capture failed");
            }
        }
        /**
         * Finalize single chunk capture and upload
         */
        async finalizeSingleChunk() {
            if (this.recordedAudioFrames.length === 0) {
                this.logError("No audio frames recorded");
                this.updateStatus("No audio captured");
                return;
            }
            this.log(`Captured ${this.recordedAudioFrames.length} audio frames`);
            // Convert audio frames to uploadable data
            const audioData = this.audioFramesToByteArray(this.recordedAudioFrames);
            // Upload audio chunk
            const uploadSuccess = await this.uploadAudioChunk(this.sessionId, 0, audioData, Date.now());
            if (uploadSuccess) {
                this.log("Audio chunk uploaded successfully!");
                this.updateStatus("Audio chunk uploaded!");
            }
            else {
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
        startRecording() {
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
        async stopRecording() {
            if (!this.isRecording)
                return;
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
        onRecordAudio() {
            if (!this.isRecording || !this.microphoneControl)
                return;
            let frameSize = this.microphoneControl.maxFrameSize;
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
        async processAudioChunk() {
            if (this.recordedAudioFrames.length === 0)
                return;
            this.chunkCount++;
            try {
                // Convert audio frames to byte array
                const audioData = this.audioFramesToByteArray(this.recordedAudioFrames);
                // Upload audio chunk
                await this.uploadAudioChunk(this.sessionId, this.chunkCount, audioData, this.recordedAudioFrames[0].timestamp);
                // Update status
                const duration = Math.floor((Date.now() - this.recordingStartTime) / 1000);
                this.updateStatus(`Recording: ${this.chunkCount} chunks (${duration}s)`);
                // Clear processed frames
                this.recordedAudioFrames = [];
                this.numberOfSamples = 0;
            }
            catch (error) {
                this.logError(`Failed to process audio chunk ${this.chunkCount}: ${error}`);
            }
        }
        /**
         * Process final audio chunk when stopping
         */
        async processFinalAudioChunk() {
            if (this.recordedAudioFrames.length > 0) {
                await this.processAudioChunk();
            }
        }
        /**
         * Convert audio frames to byte array
         */
        audioFramesToByteArray(frames) {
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
        async uploadAudioChunk(sessionId, chunkNumber, data, timestamp) {
            if (this.useRealtimeStreaming && this.isRealtimeConnected) {
                return this.uploadAudioViaRealtime(sessionId, chunkNumber, data, timestamp);
            }
            else {
                return this.uploadAudioToSupabase(sessionId, chunkNumber, data, timestamp);
            }
        }
        /**
         * Upload audio chunk via Supabase Realtime
         */
        async uploadAudioViaRealtime(sessionId, chunkNumber, data, timestamp) {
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
            }
            catch (error) {
                this.logError(`Failed to stream audio chunk ${chunkNumber} via Realtime: ${error}`);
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
         * Upload audio chunk to Supabase storage - fallback method
         */
        async uploadAudioToSupabase(sessionId, chunkNumber, data, timestamp) {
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
                }
                else {
                    this.log(`✅ Audio chunk ${chunkNumber} uploaded successfully!`);
                    return true;
                }
            }
            catch (error) {
                this.logError(`Failed to upload audio chunk ${chunkNumber}: ${error}`);
                return false;
            }
        }
        /**
         * Generate unique session ID
         */
        generateSessionId() {
            const timestamp = Date.now();
            const random = Math.random().toString(36).substring(2, 9);
            return `audio_session_${timestamp}_${random}`;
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
                    this.buttonText.text = "Stop Recording Audio";
                }
                else {
                    this.buttonText.text = "Start Recording Audio";
                }
            }
        }
        /**
         * Cleanup resources
         */
        cleanup() {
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
        log(message) {
            if (this.enableDebugLogs) {
                print(`[AudioCaptureUploader] ${message}`);
            }
        }
        logError(message) {
            print(`[AudioCaptureUploader] ERROR: ${message}`);
        }
    };
    __setFunctionName(_classThis, "AudioCaptureUploader");
    (() => {
        const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
        __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
        AudioCaptureUploader = _classThis = _classDescriptor.value;
        if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        __runInitializers(_classThis, _classExtraInitializers);
    })();
    return AudioCaptureUploader = _classThis;
})();
exports.AudioCaptureUploader = AudioCaptureUploader;
//# sourceMappingURL=AudioCaptureUploader.js.map