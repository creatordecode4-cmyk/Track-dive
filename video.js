import {
  BlobSource, BufferTarget, Conversion, ConversionCanceledError, Input, MATROSKA, MP4, MPEG_TS, Mp4OutputFormat, Output, QTFF, WEBM,
  AudioSample, VideoSample,
} from './vendor/mediabunny-1.66.8.min.js';
import { APP_NAME } from './config.js';
import { $, fillList, setupMic } from './ui.js';
import { applyEdit, clock, length, newState, parseEdit } from './video-commands.js';

const EXAMPLES = [
  'pehle 10 second kaato',
  'aakhri 5 second hatao',
  '0:05 se 0:20 tak rakho',
  'awaaz hatao',
  'reel size banao',
  'speed 2x karo',
  'upar likho Namaste dosto',
  'undo',
];

// shortcut: the new video is built in memory, so files are limited. Write to disk (OPFS) if people need bigger ones.
const lowMemory = navigator.deviceMemory <= 2;
const MAX_MB = lowMemory ? 100 : 300;

document.title = `Video edit | ${APP_NAME}`;

let original; // the picked file, never changed
let versions = []; // [{ file, state }]; the first is the original, the last is on screen
let pending = null; // what the "Haan, karo" button will do
let conversion = null;
let canceled = false;

// An error whose message is meant for the user.
const problem = (message) => Object.assign(new Error(message), { forUser: true });

function explain(error) {
  if (error.forUser) return error.message;
  if (error instanceof RangeError || /memory|allocat/i.test(error.message)) {
    return 'Phone ki memory kam pad gayi. Doosri apps band karo, ya chhota video chuno.';
  }
  if (error.name === 'NotReadableError' || error.name === 'NotFoundError') return 'Video file padhi nahi ja saki. Use dobara chuno.';
  return 'Is phone par yeh video nahi ban paya. Chhota ya doosra video try karo.';
}

const openInput = (file) => new Input({ source: new BlobSource(file), formats: [MP4, QTFF, MATROSKA, WEBM, MPEG_TS] });

/* ---------- making the video ---------- */

// Without a sound encoder the library would write raw PCM sound, which many players cannot play in an MP4.
class PlayableMp4 extends Mp4OutputFormat {
  getSupportedCodecs() {
    return super.getSupportedCodecs().filter((codec) => !/^pcm-|^(ulaw|alaw)$/.test(codec));
  }
}

// Returns a function that writes the text near the top, in at most 3 lines.
function textPainter(text, width, height) {
  return (context) => {
    let size = width / 12;
    let lines;
    do {
      context.font = `bold ${size}px system-ui, sans-serif`;
      lines = [];
      for (const word of text.split(' ')) {
        const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
        if (lines.length && context.measureText(longer).width <= width * 0.9) lines[lines.length - 1] = longer;
        else lines.push(word);
      }
      size *= 0.9;
    } while (size > 6 && (lines.length > 3 || lines.some((line) => context.measureText(line).width > width * 0.9)));
    context.textAlign = 'center';
    context.textBaseline = 'top';
    context.lineJoin = 'round';
    context.lineWidth = size / 4;
    context.strokeStyle = '#000';
    context.fillStyle = '#fff';
    lines.forEach((line, i) => {
      const y = height * 0.06 + i * size * 1.4;
      context.strokeText(line, width / 2, y);
      context.fillText(line, width / 2, y);
    });
  };
}

function videoOptions({ speed, reel, text }, width, height) {
  const options = {};
  if (reel) {
    const unit = Math.floor(Math.min(width / 9, height / 16) / 2) * 2; // even sizes, as video encoders need
    if (!unit) throw problem('Yeh video reel size ke liye bahut chhota hai.');
    options.crop = { left: Math.floor((width - 9 * unit) / 2), top: Math.floor((height - 16 * unit) / 2), width: 9 * unit, height: 16 * unit };
  }
  if (speed > 1) options.frameRate = 30 / speed; // 30 pictures a second after speeding up, not 60 or 120
  if (speed !== 1 || text) {
    let canvas;
    let context;
    let paint;
    options.process = (sample) => {
      const timing = { timestamp: sample.timestamp / speed, duration: sample.duration / speed };
      if (!text) {
        sample.setTimestamp(timing.timestamp);
        sample.setDuration(timing.duration);
        return sample;
      }
      if (!canvas) {
        canvas = new OffscreenCanvas(sample.displayWidth, sample.displayHeight);
        context = canvas.getContext('2d');
        paint = textPainter(text, canvas.width, canvas.height);
      }
      sample.draw(context, 0, 0, canvas.width, canvas.height);
      paint(context);
      return new VideoSample(canvas, timing);
    };
  }
  return options;
}

// Changes speed by resampling and then playing at the normal rate.
// shortcut: this also changes the pitch, use time stretching if people want the normal voice.
function audioOptions({ mute, speed }, sampleRate) {
  if (mute) return { discard: true };
  if (speed === 1) return {};
  return {
    sampleRate: Math.round(sampleRate / speed),
    processedSampleRate: sampleRate,
    process: (sample) => {
      const layout = { planeIndex: 0, format: 'f32' };
      const data = new ArrayBuffer(sample.allocationSize(layout));
      sample.copyTo(data, layout);
      return new AudioSample({ data, format: 'f32', numberOfChannels: sample.numberOfChannels, sampleRate, timestamp: sample.timestamp / speed });
    },
  };
}

async function render(state) {
  const input = openInput(original);
  try {
    const video = await input.getPrimaryVideoTrack();
    const audio = await input.getPrimaryAudioTrack();
    const output = new Output({ format: new PlayableMp4({ fastStart: false }), target: new BufferTarget() });
    conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      trim: { start: state.start, end: state.end },
      // Without a limit the library may keep removed seconds hidden in the file. 0.1 s only covers audio packets.
      copy: { boundaryTolerance: 0.1 },
      video: videoOptions(state, await video.getDisplayWidth(), await video.getDisplayHeight()),
      audio: audioOptions(state, await audio?.getSampleRate()),
      showWarnings: false,
    });
    const lost = conversion.discardedTracks.find(({ reason }) => reason !== 'discarded_by_user');
    if (lost?.track.isVideoTrack()) throw problem('Yeh browser is video format ko edit nahi kar sakta. Chrome try karo.');
    if (lost) throw problem('Yeh browser is video ki awaaz ko badal nahi sakta. Pehle "awaaz hatao" bolo, phir yeh edit karo.');
    if (canceled) throw new ConversionCanceledError();
    conversion.onProgress = (part) => {
      $('progress').value = part;
      $('percent').textContent = `${Math.round(part * 100)}%`;
    };
    await conversion.execute();
    return new File([output.target.buffer], `${original.name.replace(/\.[^.]*$/, '')}-edit.mp4`, { type: 'video/mp4' });
  } finally {
    conversion = null;
    input.dispose();
  }
}

/* ---------- screen ---------- */

function showVersion() {
  const { file, state } = versions.at(-1);
  URL.revokeObjectURL($('preview').src);
  const url = URL.createObjectURL(file);
  $('preview').src = url;
  const edited = versions.length > 1;
  $('info').textContent = `${edited ? 'Naya video' : 'Original video'}: ${clock(length(state))}, ${(file.size / 1e6).toFixed(1)} MB`;
  $('save').hidden = !edited;
  if (edited) {
    $('download').href = url;
    $('download').download = file.name;
    $('share').hidden = !navigator.canShare?.({ files: [file] });
  }
}

function fail(message) {
  $('message').textContent = message;
  $('message').scrollIntoView({ block: 'nearest' });
}

function setPending(next) {
  pending = next;
  $('apply').hidden = !next;
}

// While a video is being read or made, nothing else can be started.
function setBusy(busy) {
  $('controls').inert = busy;
  $('commands').hidden = busy;
}

$('file').addEventListener('change', async () => {
  const [file] = $('file').files;
  if (!file) return;
  $('message').textContent = '';
  $('editor').hidden = true;
  $('result').hidden = true;
  setPending(null);
  setBusy(true);
  let input;
  try {
    if (!window.VideoEncoder || !window.VideoDecoder) throw problem('Is browser me video edit nahi chalta. Naya Chrome, ya iPhone par iOS 16.4 ya usse naya chahiye.');
    if (file.size > MAX_MB * 1e6) {
      throw problem(`Yeh video ${Math.round(file.size / 1e6)} MB ka hai. ${lowMemory ? 'Is phone ki memory kam hai, isliye' : 'Abhi'} ${MAX_MB} MB tak ka video chalega.`);
    }
    input = openInput(file);
    if (!await input.canRead()) throw problem('Yeh file video nahi lagti, ya iska format nahi chalta. MP4, MOV ya WebM chuno.');
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw problem('Is file me video nahi mila.');
    if (!await video.canDecode()) throw problem('Yeh phone is video ka format nahi khol sakta. MP4 (H.264) video chuno.');
    const duration = await input.computeDuration();
    if (!(duration > 0)) throw problem('Is video ki lambai pata nahi chali. Doosra video chuno.');
    original = file;
    versions = [{ file, state: newState(duration, Boolean(await input.getPrimaryAudioTrack())) }];
    $('editor').hidden = false;
    showVersion();
  } catch (error) {
    fail(explain(error));
    $('file').value = ''; // so the same file can be picked again
  } finally {
    input?.dispose();
    setBusy(false);
  }
});

// Shows the edit in plain words. Nothing is processed until the user taps "Haan, karo".
function show(text) {
  if ($('editor').hidden || $('commands').hidden) return; // the mic may finish after work has started
  const edit = parseEdit(text);
  let result;
  if (!edit) result = { error: 'Yeh edit samajh nahi aaya. Neeche ke example jaisa bolo.' };
  else if (edit.type !== 'undo') result = applyEdit(versions.at(-1).state, edit);
  else if (versions.length > 1) result = { undo: true, say: 'Aakhri badlav hat jayega.' };
  else result = { error: 'Abhi tak koi badlav nahi hua hai.' };

  $('command').value = text;
  $('heard').textContent = text || '(kuch nahi)';
  $('will').textContent = result.error ? 'Abhi kuch nahi hoga' : 'Yeh hoga';
  $('say').textContent = result.error ?? result.say;
  setPending(result.error ? null : result);
  $('result').hidden = false;
  $('result').scrollIntoView({ block: 'nearest' });
}

$('apply').addEventListener('click', async () => {
  const { undo, state } = pending;
  setPending(null);
  $('result').hidden = true;
  $('message').textContent = '';
  if (undo) {
    versions.pop();
    showVersion();
    return;
  }
  canceled = false;
  $('progress').value = 0;
  $('percent').textContent = '0%';
  $('working').hidden = false;
  setBusy(true);
  try {
    versions.push({ file: await render(state), state });
    showVersion();
    $('command').value = '';
  } catch (error) {
    fail(canceled ? 'Rok diya. Video pehle jaisa hi hai.' : explain(error));
  } finally {
    $('working').hidden = true;
    setBusy(false);
  }
});

$('cancel').addEventListener('click', () => {
  canceled = true;
  conversion?.cancel();
});

$('share').addEventListener('click', async () => {
  try {
    await navigator.share({ files: [versions.at(-1).file] });
  } catch (error) {
    if (error.name !== 'AbortError') fail('Share nahi ho paya. Download karke bhejo.');
  }
});

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  $('command').blur();
  show($('command').value.trim());
});

fillList($('examples'), EXAMPLES, (command) => {
  if ($('editor').hidden) fail('Pehle video chuno.');
  else if (!$('commands').hidden) show(command);
});
setupMic(show);
