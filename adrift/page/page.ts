/* The page itself: the picture, what is written over it, and the panel with the controls. */

import './page.css'
import { phone } from './device.ts'

/** What the controls of the panel are made with. */
export interface Tools {
  choice(label: string, names: string[], at: number, act: (index: number) => void): HTMLSelectElement
  tick(label: string, on: boolean, act: (on: boolean) => void): HTMLInputElement
  /** A line to read. */
  note(text?: string): HTMLParagraphElement
}

export function toolsIn(box: HTMLElement): Tools {
  return {
    choice(label, names, at, act) {
      const line = document.createElement('label')
      line.innerHTML = '<span></span><select></select>'
      line.firstElementChild!.textContent = label
      const select = line.querySelector('select')!
      for (const name of names) select.add(new Option(name))
      select.selectedIndex = at
      select.addEventListener('change', () => {
        act(select.selectedIndex)
        // Or the walking keys would change the choice again.
        select.blur()
      })
      box.append(line)
      return select
    },
    tick(label, on, act) {
      const line = document.createElement('label')
      line.className = 'toggle'
      line.innerHTML = '<input type="checkbox"><span></span>'
      line.lastElementChild!.textContent = label
      const input = line.querySelector('input')!
      input.checked = on
      input.addEventListener('change', () => {
        act(input.checked)
        input.blur()
      })
      box.append(line)
      return input
    },
    note(text = '') {
      const line = Object.assign(document.createElement('p'), { className: 'help', textContent: text })
      box.append(line)
      return line
    },
  }
}

export function createPage() {
  document.body.innerHTML = `
    <canvas aria-label="Adrift: a small yacht at sea, seen through the eyes of someone on board."></canvas>
    <p class="aim" aria-live="polite" hidden></p><i class="dot" hidden></i><p class="helm" hidden></p>
    <header><nav aria-label="Where you are"><a href="/">REALMS</a></nav><h1>Adrift</h1><p>A wooden yacht of your own, on an endless sea.</p></header>
    <details class="panel" ${phone ? '' : 'open'}><summary>Controls</summary><form></form></details>
    <button type="button" class="board" disabled>Loading the boat</button>`
  const canvas = document.querySelector('canvas')!
  const board = document.querySelector<HTMLButtonElement>('.board')!
  const form = document.querySelector('form')!
  form.addEventListener('submit', (event) => event.preventDefault())
  const panel = document.querySelector('.panel')!

  return {
    canvas, board, form,
    tools: toolsIn(form),
    aimed: document.querySelector<HTMLElement>('.aim')!,
    helm: document.querySelector<HTMLElement>('.helm')!,
    dot: document.querySelector<HTMLElement>('.dot')!,
    /** A row of buttons. */
    buttons(all: [string, () => void][]): HTMLButtonElement[] {
      const row = Object.assign(document.createElement('div'), { className: 'buttons' })
      form.append(row)
      return all.map(([name, act]) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name })
        b.addEventListener('click', () => {
          act()
          b.blur()
        })
        row.append(b)
        return b
      })
    },
    /** Which key does what. */
    keys(lines: [string, string][]) {
      const list = Object.assign(document.createElement('dl'), { className: 'keys' })
      for (const [key, does] of lines) list.append(Object.assign(document.createElement('dt'), { textContent: key }), Object.assign(document.createElement('dd'), { textContent: does }))
      form.append(list)
    },
    /** Replaces the controls with the reason that nothing moves. */
    stop(reason: string) {
      board.remove()
      const note = Object.assign(document.createElement('p'), { className: 'panel', textContent: reason })
      note.setAttribute('role', 'alert')
      panel.replaceWith(note)
    },
  }
}
export type Page = ReturnType<typeof createPage>
