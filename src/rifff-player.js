import { loadAudioBuffers } from "./loader.js";
import { getAudioUrls, getSlots } from "./rifff.js";
import { StemsPlayer } from "./stems-player.js";

export class RifffPlayer extends StemsPlayer {
    static async fromSharedRifff(context, sharedRifff, options = {}) {
        const audioUrls = getAudioUrls(sharedRifff);
        const audioBuffers = await loadAudioBuffers(context, audioUrls);

        return new RifffPlayer(context, sharedRifff, audioBuffers, options);
    }

    /**
     * Creates a player for a Rifff whose audio has already been fetched and decoded.
     *
     * @param {AudioContext} context
     * @param {object} rifff A Rifff document (with `state.playback`).
     * @param {object[]} loops The loop documents referenced by the Rifff's slots.
     * @param {AudioBuffer[]} audioBuffers Decoded audio, one entry per item in `loops`.
     * @param {object} [options] Additional `StemsPlayer` options.
     */
    static fromRifff(context, rifff, loops, audioBuffers, options = {}) {
        return new RifffPlayer(context, { rifff, loops }, audioBuffers, options);
    }

    constructor(context, sharedRifff, audioBuffers, options = {}) {
        const stems = RifffPlayer.createStemsFromRifff(sharedRifff, audioBuffers);

        super(context, {
            ...options,
            stems,
        });

        this.sharedRifff = sharedRifff;
        this.rifff = sharedRifff.rifff;
        this.loops = sharedRifff.loops;
    }

    /**
     * Creates one stem per filled playback slot, in slot order. Empty slots and loops
     * without audio are skipped, so use `getStemIndexForSlot` to map a slot to its stem.
     */
    static createStemsFromRifff(sharedRifff, audioBuffers) {
        const { rifff, loops } = sharedRifff;
        const rifffBps = rifff.state.bps;

        return getSlots(rifff).flatMap((slot, slotIndex) => {
            const loopIndex = slot ? loops.findIndex((loop) => loop && loop._id === slot.currentLoop) : -1;
            const loop = loops[loopIndex];
            const buffer = audioBuffers[loopIndex];

            if (!loop || !buffer) {
                return [];
            }

            const loopDuration = loop.length && loop.sampleRate ? loop.length / loop.sampleRate : buffer.duration;
            const startOffset = loop.startOffsetSamples && loop.sampleRate ? loop.startOffsetSamples / loop.sampleRate : 0;
            const tempoRatio = rifffBps && loop.bps ? rifffBps / loop.bps : 1;

            return [{
                slotIndex,
                buffer,
                gain: slot.gain ?? 1,
                muted: !(slot.on ?? true),
                playbackRate: tempoRatio * (slot.playbackRate || 1),
                loopEnd: loopDuration,
                startOffset,
            }];
        });
    }

    /** Returns the stem index playing the given slot, or -1 if the slot is empty. */
    getStemIndexForSlot(slotIndex) {
        return this.stems.findIndex((stem) => stem.slotIndex === slotIndex);
    }

    get title() {
        return this.sharedRifff.title;
    }

    get creators() {
        return this.sharedRifff.creators;
    }

    get layerColours() {
        return this.rifff.layerColours;
    }

    get waveform() {
        return this.rifff.peakData;
    }
}
