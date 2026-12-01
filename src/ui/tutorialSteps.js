// Tutorial hints, one list per screen. target: CSS selector of the control to highlight (optional: the
// hint is shown without a highlight when the control is missing or hidden). slow: slows the race to 25%.
// Plain text only, no emoji.

export const STEPS = {
  menu: [
    { target: '.mm-race', text: 'Press RACE to start. You race on the track shown here.' },
    { target: '.mm-card', text: 'Pick a track with the arrows or by swiping. There are 9, from real circuits to fictional mountain roads.' },
    { target: '.mm-tiles', text: 'Tune car changes how the car drives. Garage changes your paint. Scores shows the best times.' },
    { target: '.mm-hint', text: 'W S gas and brake, A D steer, Space handbrake, C camera, E tune car, Esc pause.' },
  ],
  race: [
    { target: '#dash', slow: true, text: 'Your speed and engine revs. Use the handbrake (Space) to slide through tight corners.' },
    { target: '#minimap', slow: true, text: 'The minimap shows the track layout and where you are.' },
    { slow: true, text: 'Press E at any time to open the car tuner and change the physics while you drive. Time slows while it is open.' },
    { slow: true, text: 'C changes the camera. Esc pauses the race.' },
  ],
  tuner: [
    { target: '#settings-menu .pt-rail', text: 'Pick a part of the car here: tyres, engine, weight and more.' },
    { target: '#settings-menu .pt-rows', text: 'Change a value and the car reacts straight away. Close this screen to go back to the race.' },
  ],
  settings: [
    { target: '#game-settings .vc-tabs', text: 'Sound, picture, effects, interface and keys. Every setting is yours to change.' },
  ],
  pause: [
    { target: '#race-pause .rp-grid', text: 'Resume, restart, open settings or the tuner, or go back to the main menu.' },
  ],
  results: [
    { target: '#race-results .rr-buttons', text: 'Race again or go back to the menu. Your best laps are saved as a ghost car you can race against.' },
  ],
};
