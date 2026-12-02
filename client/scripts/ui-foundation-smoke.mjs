import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
const tokens = block => Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*(\d+ \d+ \d+);/g)].map(m => [m[1],m[2].split(' ').map(Number)]))
const light = tokens(css.match(/:root \{([\s\S]*?)\n  \}/)[1])
const dark = tokens(css.match(/:root\[data-theme="dark"\] \{([\s\S]*?)\n  \}/)[1])
const luminance = values => values.map(v => v/255).map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4).reduce((sum,v,i) => sum+v*[.2126,.7152,.0722][i],0)
const contrast = (a,b) => (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05)
// Exact original light palette; the accessible text variants are separate.
const original = {bg:[247,243,239],surface:[255,255,255],primary:[143,63,79],'primary-hover':[116,48,62],border:[228,218,210],'text-primary':[41,35,35],'text-secondary':[102,92,92],'text-muted':[140,130,130],success:[47,135,96],warning:[183,122,37],danger:[185,67,67],info:[82,122,158]}
for (const [key,value] of Object.entries(original)) assert.deepEqual(light[key],value,'Original light token: '+key)
for (const [name,palette] of [['light',light],['dark',dark]]) {
  for (const background of ['bg','surface','surface-elevated','surface-hover']) {
    for (const foreground of ['text-primary','text-secondary','text-muted-foreground','primary','success-foreground','warning-foreground','danger-foreground','info-foreground']) {
      assert(palette[foreground] && palette[background], `Missing ${name} token`)
      assert(contrast(palette[foreground],palette[background]) >= 4.5, `${name}: ${foreground} on ${background} needs 4.5:1 contrast`)
    }
  }
  for (const status of ['success','warning','danger','info']) {
    const tinted = palette.surface.map((value,i) => value * .9 + palette[status][i] * .1)
    assert(contrast(palette[status+'-foreground'],tinted)>=4.5, name+': '+status+' badge contrast')
  }
  assert(contrast(palette['on-primary'],palette.primary)>=4.5)
  assert(contrast(palette['on-primary'],palette['primary-hover'])>=4.5)
  assert(contrast(palette['on-danger'],palette.danger)>=4.5)
}
assert(css.includes('prefers-reduced-motion'))
assert(css.includes('100dvh'))
console.log('PASS: light/dark semantic token coverage, text contrast, reduced-motion and dynamic viewport styles')
