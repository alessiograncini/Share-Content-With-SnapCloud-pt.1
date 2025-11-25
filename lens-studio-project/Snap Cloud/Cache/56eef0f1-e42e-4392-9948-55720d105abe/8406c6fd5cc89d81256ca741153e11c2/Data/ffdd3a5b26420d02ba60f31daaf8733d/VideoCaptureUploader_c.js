if (script.onAwake) {
    script.onAwake();
    return;
}
function checkUndefined(property, showIfData) {
    for (var i = 0; i < showIfData.length; i++) {
        if (showIfData[i][0] && script[showIfData[i][0]] != showIfData[i][1]) {
            return;
        }
    }
    if (script[property] == undefined) {
        throw new Error("Input " + property + " was not provided for the object " + script.getSceneObject().name);
    }
}
// @input AssignableType snapCloudRequirements {"hint":"Reference to SnapCloudRequirements for centralized Supabase configuration"}
// @input string storageBucket = "specs-bucket" {"hint":"Supabase Storage bucket name for video frames"}
// @input float batchSize = 3 {"hint":"Batch size for frame uploads (reduces individual requests)", "widget":"slider", "min":1, "max":10, "step":1}
// @input string realtimeChannelName = "video-frames" {"hint":"Realtime channel name for frame streaming"}
// @input bool useRealtimeStreaming {"hint":"Use Supabase Realtime for continuous frame streaming (disabled for large frames)"}
// @input float imageQuality = 75 {"hint":"Image quality for JPEG compression (0-100)", "widget":"slider", "min":1, "max":100, "step":1}
// @input float captureFrameRate = 10 {"hint":"Frames per second for continuous capture", "widget":"slider", "min":1, "max":30, "step":1}
// @input float maxRecordingDuration = 30 {"hint":"Maximum recording duration in seconds", "widget":"slider", "min":1, "max":60, "step":1}
// @input AssignableType_1 recordButton {"hint":"Button to start/stop recording"}
// @input Component.Text statusText {"hint":"Text component to display status"}
// @input Component.Text buttonText {"hint":"Text component to display button state (Start/Stop)"}
// @input Component.Image previewImage {"hint":"Image component to display captured frame preview"}
// @input bool enableDebugLogs = true {"hint":"Enable detailed debug logging"}
// @input bool testSingleFrame = true {"hint":"Test with single frame capture before continuous"}
if (!global.BaseScriptComponent) {
    function BaseScriptComponent() {}
    global.BaseScriptComponent = BaseScriptComponent;
    global.BaseScriptComponent.prototype = Object.getPrototypeOf(script);
    global.BaseScriptComponent.prototype.__initialize = function () {};
    global.BaseScriptComponent.getTypeName = function () {
        throw new Error("Cannot get type name from the class, not decorated with @component");
    };
}
var Module = require("../../../../Modules/Src/Assets/VideoCapture/VideoCaptureUploader");
Object.setPrototypeOf(script, Module.VideoCaptureUploader.prototype);
script.__initialize();
let awakeEvent = script.createEvent("OnAwakeEvent");
awakeEvent.bind(() => {
    checkUndefined("snapCloudRequirements", []);
    checkUndefined("storageBucket", []);
    checkUndefined("batchSize", []);
    checkUndefined("realtimeChannelName", []);
    checkUndefined("useRealtimeStreaming", []);
    checkUndefined("imageQuality", []);
    checkUndefined("captureFrameRate", []);
    checkUndefined("maxRecordingDuration", []);
    checkUndefined("recordButton", []);
    checkUndefined("enableDebugLogs", []);
    checkUndefined("testSingleFrame", []);
    if (script.onAwake) {
       script.onAwake();
    }
});
