#import <AVFoundation/AVFoundation.h>

NS_ASSUME_NONNULL_BEGIN
/// Слушает басы в играющей песне и вызывает блок на каждый удар.
@interface BeatTap : NSObject
+ (void)attachToItem:(AVPlayerItem *)item track:(AVAssetTrack *)track onBeat:(void (^)(void))onBeat NS_SWIFT_NAME(attach(to:track:onBeat:));
@end
NS_ASSUME_NONNULL_END
