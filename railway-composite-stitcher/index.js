const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const ffmpeg = require('fluent-ffmpeg');
const fs = require('fs').promises;
const path = require('path');
const axios = require('axios');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 8080;

// Initialize Supabase client
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'composite-stitcher' });
});

// Main stitching endpoint
app.post('/stitch', async (req, res) => {
  const { 
    sessionId, 
    bucket, 
    frameRate, 
    sampleRate,
    videoStorageFolder,
    audioStorageFolder,
    stitchedOutputFolder
  } = req.body;
  
  console.log(`[STITCH] Starting job for session: ${sessionId}`);
  
  // Respond immediately - processing will continue in background
  res.json({ 
    status: 'processing', 
    sessionId,
    message: 'Stitching job started' 
  });
  
  // Process in background
  processStitchJob(
    sessionId, 
    bucket, 
    frameRate, 
    sampleRate,
    videoStorageFolder || 'composite-video',
    audioStorageFolder || 'composite-audio',
    stitchedOutputFolder || 'composite-stitched'
  ).catch(error => {
    console.error(`[STITCH ERROR] ${sessionId}:`, error);
  });
});

async function processStitchJob(sessionId, bucket, frameRate, sampleRate, videoStorageFolder, audioStorageFolder, stitchedOutputFolder) {
  const workDir = `/tmp/${sessionId}`;
  const framesDir = `${workDir}/frames`;
  const audioDir = `${workDir}/audio`;
  
  try {
    // Create work directories
    await fs.mkdir(framesDir, { recursive: true });
    await fs.mkdir(audioDir, { recursive: true });
    
    console.log(`[DOWNLOAD] Fetching metadata for ${sessionId}`);
    
    // Get metadata
    const { data: metadataFiles } = await supabase.storage
      .from(bucket)
      .list(`metadata/${sessionId}`);
    
    if (!metadataFiles || metadataFiles.length === 0) {
      throw new Error('No metadata found');
    }
    
    // Download and parse final stats
    const { data: statsData } = await supabase.storage
      .from(bucket)
      .download(`metadata/${sessionId}/final_stats.json`);
    
    const statsText = await statsData.text();
    const stats = JSON.parse(statsText);
    
    console.log(`[INFO] Frames: ${stats.recordingStats.totalFrames}, Audio chunks: ${stats.recordingStats.totalAudioChunks}`);
    
    // Download all video frames
    console.log(`[DOWNLOAD] Downloading ${stats.recordingStats.totalFrames} frames...`);
    let downloadedFrames = 0;
    for (let i = 1; i <= stats.recordingStats.totalFrames; i++) {
      const framePath = `${videoStorageFolder}/${sessionId}/frame_${String(i).padStart(5, '0')}.jpg`;
      const { data, error } = await supabase.storage
        .from(bucket)
        .download(framePath);
      
      if (error) {
        console.error(`[ERROR] Failed to download frame ${i}: ${error.message}`);
        continue;
      }
      
      if (data) {
        const buffer = Buffer.from(await data.arrayBuffer());
        if (buffer.length === 0) {
          console.error(`[ERROR] Frame ${i} is empty (0 bytes)`);
          continue;
        }
        await fs.writeFile(`${framesDir}/frame_${String(i).padStart(5, '0')}.jpg`, buffer);
        downloadedFrames++;
      }
      
      if (i % 50 === 0) {
        console.log(`[DOWNLOAD] Progress: ${i}/${stats.recordingStats.totalFrames} frames (${downloadedFrames} valid)`);
      }
    }
    
    console.log(`[DOWNLOAD] Downloaded ${downloadedFrames} valid frames out of ${stats.recordingStats.totalFrames}`);
    
    if (downloadedFrames === 0) {
      throw new Error('No valid frames downloaded');
    }
    
    // Download all audio chunks as WAV files
    console.log(`[DOWNLOAD] Downloading ${stats.recordingStats.totalAudioChunks} audio chunks as WAV...`);
    let downloadedAudio = 0;
    for (let i = 1; i <= stats.recordingStats.totalAudioChunks; i++) {
      const audioPath = `${audioStorageFolder}/${sessionId}/audio_chunk_${i}.wav`;
      const { data, error } = await supabase.storage
        .from(bucket)
        .download(audioPath);
      
      if (error) {
        console.error(`[ERROR] Failed to download audio chunk ${i}: ${error.message}`);
        continue;
      }
      
      if (data) {
        const buffer = Buffer.from(await data.arrayBuffer());
        console.log(`[DOWNLOAD] Audio chunk ${i}: ${buffer.length} bytes (WAV)`);
        await fs.writeFile(`${audioDir}/audio_chunk_${i}.wav`, buffer);
        downloadedAudio++;
      }
    }
    
    console.log(`[DOWNLOAD] Downloaded ${downloadedAudio} WAV audio chunks out of ${stats.recordingStats.totalAudioChunks}`);
    
    console.log(`[STITCH] Creating video from frames...`);
    
    // Check if frames exist
    const frameFiles = await fs.readdir(framesDir);
    console.log(`[DEBUG] Frames in directory: ${frameFiles.length}`);
    console.log(`[DEBUG] First few frames: ${frameFiles.slice(0, 5).join(', ')}`);
    
    const videoOutputPath = `${workDir}/video_only.mp4`;
    const audioOutputPath = `${workDir}/audio.wav`;
    const finalOutputPath = `${workDir}/final.mp4`;
    
    // Step 1: Create video from frames
    await new Promise((resolve, reject) => {
      ffmpeg()
        .input(`${framesDir}/frame_%05d.jpg`)
        .inputOptions([
          '-framerate', String(frameRate),
          '-start_number', '1'
        ])
        .videoCodec('libx264')
        .videoFilters([
          'scale=trunc(iw/2)*2:trunc(ih/2)*2'  // Ensure even dimensions for H.264
        ])
        .outputOptions([
          '-pix_fmt yuv420p',
          '-preset medium',
          '-crf 23'
        ])
        .output(videoOutputPath)
        .on('start', cmd => console.log('[FFMPEG] Video command:', cmd))
        .on('progress', progress => {
          if (progress.percent) {
            console.log(`[FFMPEG] Video progress: ${progress.percent.toFixed(1)}%`);
          }
        })
        .on('stderr', (stderrLine) => {
          console.log('[FFMPEG STDERR]', stderrLine);
        })
        .on('end', () => {
          console.log('[FFMPEG] Video created successfully');
          resolve();
        })
        .on('error', (err, stdout, stderr) => {
          console.error('[FFMPEG ERROR]', err.message);
          console.error('[FFMPEG STDERR]', stderr);
          reject(err);
        })
        .run();
    });
    
    // Step 2: Combine audio chunks (now WAV files)
    if (downloadedAudio > 0) {
      console.log(`[STITCH] Combining ${downloadedAudio} WAV audio chunks...`);
      
      // Create a list of WAV files for FFmpeg concat
      const audioListPath = `${audioDir}/audio_list.txt`;
      const audioLines = [];
      
      for (let i = 1; i <= stats.recordingStats.totalAudioChunks; i++) {
        const chunkPath = `${audioDir}/audio_chunk_${i}.wav`;
        try {
          await fs.access(chunkPath);
          audioLines.push(`file '${chunkPath}'`);
        } catch {
          console.warn(`[WARNING] Audio chunk ${i} not found, skipping`);
        }
      }
      
      if (audioLines.length > 0) {
        await fs.writeFile(audioListPath, audioLines.join('\n'));
        
        // Concatenate WAV files using FFmpeg with explicit sample rate
        await new Promise((resolve, reject) => {
          ffmpeg()
            .input(audioListPath)
            .inputOptions(['-f', 'concat', '-safe', '0'])
            .audioCodec('pcm_s16le')  // Re-encode to ensure correct format
            .audioFrequency(sampleRate || 44100)  // Explicitly set sample rate
            .audioChannels(1)  // Mono audio
            .output(audioOutputPath)
            .on('start', cmd => console.log('[FFMPEG] Audio concat command:', cmd))
            .on('end', () => {
              console.log('[FFMPEG] Audio concatenated successfully');
              resolve();
            })
            .on('error', (err, stdout, stderr) => {
              console.error('[FFMPEG AUDIO ERROR]', err.message);
              console.error('[FFMPEG STDERR]', stderr);
              reject(err);
            })
            .run();
        });
      } else {
        console.warn('[WARNING] No audio chunks to concatenate');
        downloadedAudio = 0;
      }
    } else {
      console.log('[INFO] No audio chunks downloaded - will create video-only');
    }
    
    // Step 3: Merge video and audio (if audio exists)
    let finalVideoPath;
    
    if (downloadedAudio > 0) {
      console.log(`[STITCH] Merging video and audio with sample rate: ${sampleRate || 44100}Hz...`);
      await new Promise((resolve, reject) => {
        ffmpeg()
          .input(videoOutputPath)
          .input(audioOutputPath)
          .videoCodec('copy')
          .audioCodec('aac')
          .audioFrequency(sampleRate || 44100)  // Explicitly preserve sample rate
          .audioBitrate('128k')
          .audioChannels(1)  // Mono audio
          .outputOptions(['-shortest'])
          .output(finalOutputPath)
          .on('start', cmd => console.log('[FFMPEG] Merge command:', cmd))
          .on('end', () => {
            console.log('[FFMPEG] Final video with audio created successfully');
            resolve();
          })
          .on('error', (err, stdout, stderr) => {
            console.error('[FFMPEG MERGE ERROR]', err.message);
            console.error('[FFMPEG STDERR]', stderr);
            reject(err);
          })
          .run();
      });
      finalVideoPath = finalOutputPath;
    } else {
      console.log('[INFO] No audio - using video-only file');
      finalVideoPath = videoOutputPath;
    }
    
    // Step 4: Upload final video to Supabase
    console.log(`[UPLOAD] Uploading final video to ${stitchedOutputFolder}/${sessionId}/final.mp4...`);
    const finalVideoBuffer = await fs.readFile(finalVideoPath);
    
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(`${stitchedOutputFolder}/${sessionId}/final.mp4`, finalVideoBuffer, {
        contentType: 'video/mp4',
        upsert: true
      });
    
    if (uploadError) {
      throw uploadError;
    }
    
    console.log(`[SUCCESS] Video stitched and uploaded: ${sessionId}`);
    
    // Cleanup temp files
    await fs.rm(workDir, { recursive: true, force: true });
    
    // Update metadata with completion status
    const completionMetadata = {
      sessionId,
      status: 'completed',
      completedAt: new Date().toISOString(),
      outputPath: `${stitchedOutputFolder}/${sessionId}/final.mp4`
    };
    
    await supabase.storage
      .from(bucket)
      .upload(`metadata/${sessionId}/completion.json`, 
        JSON.stringify(completionMetadata, null, 2), {
        contentType: 'application/json',
        upsert: true
      });
    
  } catch (error) {
    console.error(`[ERROR] Stitching failed for ${sessionId}:`, error);
    
    // Upload error status
    const errorMetadata = {
      sessionId,
      status: 'failed',
      error: error.message,
      failedAt: new Date().toISOString()
    };
    
    await supabase.storage
      .from(bucket)
      .upload(`metadata/${sessionId}/error.json`, 
        JSON.stringify(errorMetadata, null, 2), {
        contentType: 'application/json',
        upsert: true
      });
    
    // Cleanup on error
    try {
      await fs.rm(workDir, { recursive: true, force: true });
    } catch (cleanupError) {
      console.error('[CLEANUP ERROR]:', cleanupError);
    }
    
    throw error;
  }
}

app.listen(PORT, () => {
  console.log(`🎬 Composite Stitcher running on port ${PORT}`);
  console.log(`✅ Health check: http://localhost:${PORT}/health`);
});

