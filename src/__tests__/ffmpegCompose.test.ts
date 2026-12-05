import { describe, expect, it } from 'vitest'
import {
  buildDrawText, buildEnable, buildFadeFilter, buildFfmpegArgs, buildFfmpegCommand,
  buildRotateFilter, buildScaleCropFilter, buildSlideX, buildZoompanFilter, escapeDrawText,
  type ComposeSpec,
} from '../lib/ffmpegCompose'

const base: ComposeSpec = {
  base: { type: 'video', url: 'https://x/ref.mp4', loop: true },
  scenes: [
    { sceneIndex: 0, startTime: 0, endTime: 5, image_url: 'https://x/p1.jpg', text: 'WE ARE OPEN', textZone: { x: 0.1, y: 0.1, w: 0.8, h: 0.2 } },
    { sceneIndex: 1, startTime: 5, endTime: 10, image_url: 'https://x/p2.jpg' },
  ],
  brand: { brandName: 'Bite Me Baby', headline: 'WE ARE OPEN', hours: '10:00–20:00', contact: 'ทักแชท' },
  audio: { mode: 'keep' },
  fontPath: '/usr/share/fonts/truetype/sarabun/Sarabun-Regular.ttf',
  output: 'videos/job-1.mp4',
}

describe('escapeDrawText', () => {
  it('escapes backslash, colon, quote and percent', () => {
    expect(escapeDrawText("a:b'c%d\\e")).toBe("a\\:b\\'c\\%d\\\\e")
  })
})

describe('buildScaleCropFilter / buildEnable', () => {
  it('fills target frame', () => {
    expect(buildScaleCropFilter(1080, 1920)).toBe('scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1')
  })
  it('builds between() enable', () => {
    expect(buildEnable(0, 5)).toBe('between(t,0,5)')
  })
})

describe('buildDrawText', () => {
  it('includes fontfile, text, enable and pixel coords', () => {
    const f = buildDrawText('WE ARE OPEN', '/f.ttf', 80, { x: 0.1, y: 0.1, w: 0.8, h: 0.2 }, 1080, 1920, 0, 5)
    expect(f).toContain("fontfile='/f.ttf'")
    expect(f).toContain('text=\'WE ARE OPEN\'')
    expect(f).toContain('fontsize=80')
    expect(f).toContain('x=108')
    expect(f).toContain('y=192')
    expect(f).toContain("enable='between(t,0,5)'")
  })
})

describe('buildFfmpegArgs', () => {
  it('loops the background video input', () => {
    const args = buildFfmpegArgs(base)
    expect(args.slice(0, 2)).toEqual(['-stream_loop', '-1'])
  })
  it('does not loop an image base', () => {
    const args = buildFfmpegArgs({ ...base, base: { type: 'image', url: 'https://x/bg.jpg' } })
    expect(args.slice(0, 2)).toEqual(['-i', 'https://x/bg.jpg'])
    expect(args).not.toContain('-stream_loop')
  })
  it('scales/crops base and overlays each scene image with enable', () => {
    const args = buildFfmpegArgs(base)
    const fc = args[args.indexOf('-filter_complex') + 1]
    expect(fc).toContain('scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1[basev]')
    expect(fc).toContain("overlay=x='(W-w)/2':y=H*0.30:enable='between(t,0,5)'")
    expect(fc).toContain("overlay=x='(W-w)/2':y=H*0.30:enable='between(t,5,10)'")
  })
  it('draws Thai text only when a font path is set', () => {
    const withFont = buildFfmpegArgs(base).join(';')
    expect(withFont).toContain('drawtext=fontfile=')
    const noFont = buildFfmpegArgs({ ...base, fontPath: null }).join(';')
    expect(noFont).not.toContain('drawtext=')
  })
  it('maps libx264 + aac and the output path', () => {
    const args = buildFfmpegArgs(base)
    expect(args).toContain('libx264')
    expect(args).toContain('aac')
    expect(args[args.length - 1]).toBe('videos/job-1.mp4')
  })
  it('keeps original audio when mode = keep', () => {
    const args = buildFfmpegArgs(base)
    expect(args).toContain('0:a')
    expect(args.join(';')).not.toContain('amix')
  })
  it('replaces audio when mode = replace', () => {
    const args = buildFfmpegArgs({ ...base, audio: { mode: 'replace', url: 'https://x/song.mp3', volume: 0.8, fade: 1, start: 2 } })
    const fc = args[args.indexOf('-filter_complex') + 1]
    expect(fc).toContain('atrim=start=2')
    expect(fc).toContain('volume=0.8')
    expect(fc).toContain('[aout]')
  })
  it('mixes audio when mode = mix', () => {
    const args = buildFfmpegArgs({ ...base, audio: { mode: 'mix', url: 'https://x/song.mp3', volume: 0.5 } })
    const fc = args[args.indexOf('-filter_complex') + 1]
    expect(fc).toContain('amix=inputs=2:duration=first')
  })
  it('is deterministic', () => {
    expect(buildFfmpegArgs(base)).toEqual(buildFfmpegArgs(base))
  })
  it('buildFfmpegCommand prefixes the binary', () => {
    expect(buildFfmpegCommand(base, '/usr/bin/ffmpeg').startsWith('/usr/bin/ffmpeg ')).toBe(true)
  })
  it('omits -t when maxDuration is unset', () => {
    const args = buildFfmpegArgs(base)
    expect(args).not.toContain('-t')
  })
  it('adds -t <maxDuration> when set, before -shortest', () => {
    const args = buildFfmpegArgs({ ...base, maxDuration: 15 })
    const ti = args.indexOf('-t')
    expect(ti).toBeGreaterThan(-1)
    expect(args[ti + 1]).toBe('15')
    // -t must precede -shortest so the cap is applied.
    expect(args.indexOf('-shortest')).toBeGreaterThan(ti)
  })
  it('ignores non-positive maxDuration', () => {
    const args = buildFfmpegArgs({ ...base, maxDuration: 0 })
    expect(args).not.toContain('-t')
  })
})

describe('effect filter builders', () => {
  it('buildFadeFilter fades in and out with alpha', () => {
    const f = buildFadeFilter(0, 4, 0.5)
    expect(f).toContain('fade=t=in:st=0:d=0.5:alpha=1')
    expect(f).toContain('fade=t=out:st=3.5:d=0.5:alpha=1')
  })
  it('buildZoompanFilter sets output size and frame count', () => {
    const z = buildZoompanFilter(864, 1536, 4, 30)
    expect(z).toContain('zoompan=')
    expect(z).toContain('d=120')
    expect(z).toContain('s=864x1536')
  })
  it('buildRotateFilter oscillates gently', () => {
    expect(buildRotateFilter()).toContain('rotate=')
    expect(buildRotateFilter()).toContain('sin')
  })
  it('buildSlideX slides in then centers', () => {
    const x = buildSlideX(2)
    expect(x).toContain('t,2+0.5')
    expect(x).toContain('(W-w)/2')
  })
})

describe('buildFfmpegArgs effects + backdrop', () => {
  it('draws backdrop behind the base when present', () => {
    const args = buildFfmpegArgs({ ...base, backdrop: { type: 'image', url: 'https://x/back.jpg' } })
    const fc = args[args.indexOf('-filter_complex') + 1]
    expect(fc).toContain('[bg]')
    expect(fc).toContain('[bg][basev]overlay=0:0[v0]')
    // backdrop is input 0, base is input 1
    expect(args[1]).toBe('https://x/back.jpg')
  })
  it('applies zoom effect via zoompan', () => {
    const args = buildFfmpegArgs({ ...base, effect: 'zoom' })
    const fc = args[args.indexOf('-filter_complex') + 1]
    expect(fc).toContain('zoompan=')
  })
  it('applies rotate effect via rotate + rgba', () => {
    const args = buildFfmpegArgs({ ...base, effect: 'rotate' })
    const fc = args[args.indexOf('-filter_complex') + 1]
    expect(fc).toContain('format=rgba')
    expect(fc).toContain('rotate=')
  })
  it('applies fade effect via fade alpha', () => {
    const args = buildFfmpegArgs({ ...base, effect: 'fade' })
    const fc = args[args.indexOf('-filter_complex') + 1]
    expect(fc).toContain('fade=t=in')
  })
  it('applies slide effect via slide x expression', () => {
    const args = buildFfmpegArgs({ ...base, effect: 'slide' })
    const fc = args[args.indexOf('-filter_complex') + 1]
    expect(fc).toContain('overlay=x=\'if(lt(t,')
  })
  it('per-scene effect overrides the default', () => {
    const args = buildFfmpegArgs({
      ...base,
      effect: 'none',
      scenes: [{ sceneIndex: 0, startTime: 0, endTime: 5, image_url: 'https://x/p1.jpg', effect: 'zoom' }],
    })
    const fc = args[args.indexOf('-filter_complex') + 1]
    expect(fc).toContain('zoompan=')
  })
})