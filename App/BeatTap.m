#import "BeatTap.h"
#import <MediaToolbox/MediaToolbox.h>
#import <math.h>

typedef struct {
    void *block;
    double rate, average, clock, lastBeat;
    float low1, low2, coef, energy;
    int channels, count;
    bool usable, interleaved;
} BeatState;

static void beatInit(MTAudioProcessingTapRef tap, void *info, void **storage) {
    BeatState *s = calloc(1, sizeof(BeatState));
    s->block = info;
    s->lastBeat = -1;
    *storage = s;
}

static void beatFinalize(MTAudioProcessingTapRef tap) {
    BeatState *s = MTAudioProcessingTapGetStorage(tap);
    if (!s) return;
    if (s->block) CFRelease(s->block);
    free(s);
}

static void beatPrepare(MTAudioProcessingTapRef tap, CMItemCount maxFrames, const AudioStreamBasicDescription *format) {
    BeatState *s = MTAudioProcessingTapGetStorage(tap);
    s->rate = format->mSampleRate > 0 ? format->mSampleRate : 44100;
    s->channels = MAX(1, (int)format->mChannelsPerFrame);
    s->usable = (format->mFormatFlags & kAudioFormatFlagIsFloat) && format->mBitsPerChannel == 32;
    s->interleaved = !(format->mFormatFlags & kAudioFormatFlagIsNonInterleaved);
    s->coef = (float)(1.0 - exp(-2.0 * M_PI * 140.0 / s->rate));
}

static void beatUnprepare(MTAudioProcessingTapRef tap) {}

static void beatProcess(MTAudioProcessingTapRef tap, CMItemCount frames, MTAudioProcessingTapFlags flags, AudioBufferList *buffers, CMItemCount *framesOut, MTAudioProcessingTapFlags *flagsOut) {
    if (MTAudioProcessingTapGetSourceAudio(tap, frames, buffers, flagsOut, NULL, framesOut) != noErr) return;
    BeatState *s = MTAudioProcessingTapGetStorage(tap);
    if (!s || !s->usable || buffers->mNumberBuffers < 1 || !buffers->mBuffers[0].mData) return;
    const float *data = buffers->mBuffers[0].mData;
    const int step = s->interleaved ? s->channels : 1;
    const CMItemCount total = MIN(*framesOut, (CMItemCount)(buffers->mBuffers[0].mDataByteSize / sizeof(float) / step));
    for (CMItemCount i = 0; i < total; i++) {
        s->low1 += s->coef * (data[i * step] - s->low1);
        s->low2 += s->coef * (s->low1 - s->low2);
        s->energy += s->low2 * s->low2;
        if (++s->count < 512) continue;
        const double level = sqrt(s->energy / 512.0), length = 512.0 / s->rate;
        s->clock += length;
        if (level > 0.012 && level > s->average * 1.25 && s->clock - s->lastBeat > 0.23) {
            s->lastBeat = s->clock;
            void (^block)(void) = (__bridge void (^)(void))s->block;
            dispatch_async(dispatch_get_main_queue(), block);
        }
        s->average += (level - s->average) * MIN(1.0, length / 0.45);
        s->energy = 0;
        s->count = 0;
    }
}

@implementation BeatTap
+ (void)attachToItem:(AVPlayerItem *)item track:(AVAssetTrack *)track onBeat:(void (^)(void))onBeat {
    MTAudioProcessingTapCallbacks calls;
    memset(&calls, 0, sizeof(calls));
    calls.version = kMTAudioProcessingTapCallbacksVersion_0;
    calls.clientInfo = (void *)CFBridgingRetain([onBeat copy]);
    calls.init = beatInit;
    calls.finalize = beatFinalize;
    calls.prepare = beatPrepare;
    calls.unprepare = beatUnprepare;
    calls.process = beatProcess;
    MTAudioProcessingTapRef tap = NULL;
    if (MTAudioProcessingTapCreate(kCFAllocatorDefault, &calls, kMTAudioProcessingTapCreationFlag_PostEffects, &tap) != noErr || !tap) return;
    AVMutableAudioMixInputParameters *input = [AVMutableAudioMixInputParameters audioMixInputParametersWithTrack:track];
    input.audioTapProcessor = tap;
    AVMutableAudioMix *mix = [AVMutableAudioMix audioMix];
    mix.inputParameters = @[input];
    item.audioMix = mix;
    CFRelease(tap);
}
@end
