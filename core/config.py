"""Every tunable constant of the watermark system in one place (ARCHITECTURE.md section 3.4)."""

SEGMENT_SEC = 2          # seconds per A/B segment (measured: 2 s halves the leak length needed)
CODE_LEN = 16            # bits per student code = segments before the A/B pattern repeats
MIN_DISTANCE = 6         # every two student codes differ in at least this many positions

AUDIO_GAIN = 1.0         # AudioSeal watermark strength (SNR about 23 dB)
VIDEO_GAIN = 2.0         # VideoSeal residual strength (PSNR about 42 dB)
VIDEO_EMBED_H = 540      # height the VideoSeal model sees; the residual is upscaled to the real size

LOCK_FRACTION = 0.5      # clock fit must explain at least this share of the valid windows
DETECT_FPS = 6           # frames per second sampled from the leak for detection
DETECT_GROUP = 3         # frames per detection window (3 frames at 6 fps = 0.5 s)
DETECT_W, DETECT_H = 960, 540   # frames are scaled to this size before detection
AUDIO_SR = 16000         # AudioSeal sample rate
AUDIO_HOP_SEC = 0.5      # audio detection windows are SEGMENT_SEC long and start this far apart

TAU = 0.95               # accuse only if the best student's posterior is at least this
MIN_MATCH = 0.8           # ... and the best code agrees with the leak in this share of the observed positions
K_MIN = 3                # ... and best and runner-up differ in this many observed positions
# Posterior temperature: posterior = softmax(BETA * score). Fitted by bench/calibrate.py on the
# 2 s calibration run and stored in bench/out/calibration.json ("beta": 0.21213502278774837).
BETA = 0.2121

GATE_MIN = 0.6           # quality gate: share of windows that must still read right after each attack
GATE_RETRIES = 2         # extra attempts with a higher video gain if the gate fails
GATE_GAIN_STEP = 0.5
