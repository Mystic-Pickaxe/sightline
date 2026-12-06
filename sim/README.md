# Sightline simulator

Runs the real app code from `index.html` in Node, with a pretend phone, so you can test
thousands of measurements without going outside. It needs no packages, just Node.

The simulated student makes the mistakes real people make: the tilt sensor reads a little
off, the camera bump tips the phone during calibration, hands shake, the tap jolts the phone,
the dot isn't exactly on the target, the typed eye height isn't exactly where the camera is,
the phone moves a few cm as you tilt it, and tapes and paced distances are slightly wrong.
The sizes of these errors are in `DEFAULTS` in `world.js`. They are estimates, so try changing them.

```
node sim/run.js 300                      # accuracy of every mode
node sim/run.js 300 stand=guided         # student stands where the app suggests
node sim/budget.js 150 stand=guided      # which error source matters most
node sim/compare.js release 250 stand=guided   # old app vs new app, same students
node sim/run.js 300 target=person hErr=0.3     # measuring a person, phone height guessed badly
```

`compare.js` needs `SIM_BASELINE` set to the path of an older copy of `index.html`.
Any setting can be changed from the command line, e.g. `calibrate=false`, `sensorBias=0.5`,
`reach=0:0` (a range is written `low:high`).
