<H1>VectorChase - GitHub Game-off 2026</H1>

Hi!

I'm Oleg, a solo teenage JavaScript game hobbyist and this is my GitHub Game-Off 2026 (SHIFT) project. (Also it's my first time participating in a coding competition.)

Play VectorChase Live in Your Browser --> vector-chase.netlify.app

**Note: If you see a link, copy it into your browser, I couldn't make it to open properly from the github page)

<H2>Project Backstory</H2>

To be honest, this was not supposed to be my Game-Off submission. Let me elaborate. When the competition had just begun, I had a very ambitious idea for the theme of "shift" - a 2D platformer where you can press [shift] to go 500 years into the future, turning the city you were navigating into an apocalyptic landscape. All enemies would be eliminated in this other dimension, but navigation is by no means easier (quite the opposite actually). You can see the unfinished version of this "game" (if you can call it that) in my game-off-2026-shift repository. Because of my busy schedule (and questionable task prioritization), by the middle of the month I had accomplished basic platformer movement and block collisions. That in turn crashed my motivation and I ultimately gave up on the project.

<H2>The Final Hope</H2>

I hope that title was at least somewhat epic. Anyways, at the beginning of the month I also started a project named VectorChase - a 3D 1st/3rd POV racing game where you can tune the car's physics (power output, friction coefficient, mass distribution, etc.) real-time in order to attack the upcoming turn in the best way possible. In order to achieve this ambitious goal, I started absolutely min-maxing my free Claude tier on Sonnet 5.5 (Medium) three times a day. As a result, the game was born and will continue thriving, hopefully for a very long time. You can also read the game documentation in the actual README.md file. When my platformer stalled, I realized that pivoting to VectorChase—where you literally shift your car's physics parameters mid-race to match upcoming turns—was actually a much stronger, more original interpretation of the theme "shift".

<H2>About AI Use</H2>

Well, not much to say here. This project was built using AI-assisted coding. While I wouldn't have been able to write a game this complex on my own in three lifespans of an Aldabra giant tortoise, I handled all the game design, parameter balancing, track testing, and iteration. The best thing I have ever coded completely by hand was a 2D arena shooter named ShapeDodge (check out the repo at oleg-ryzhov/ShapeDodge and the hosted web app at shapedodge-game.netlify.app, I really want some visitors :D). Back to the topic - all code (and the README.md file) was written by Claude Sonnet 5.5 in Medium effort, while every design decision and mechanic was made exclusively by me, using the LLM as my engineering tool in accordance with the competition's AI disclosure rules.

<H2>How to Play My Game</H2>

To make it easy for anyone to test without downloading anything, my games are playable directly in a web browser. Unlike my earlier single-file projects, VectorChase uses Node.js as a local build tool to compile the project (read README.md for local setup details), which is why the compiled web build is hosted live on vector-chase.netlify.app.

<H2>Quick Guide for New Players</H2>

When you first enter the game, write your preferred username and press Register. Profiles and scores are currently saved locally in your browser's localStorage (cloud leaderboards are planned for a future update). After you have registered, you can select your skin in the Garage (I personally think Aurora and Inferno are the best ones but see for yourself). Next, choose the map you want to play (4 maps are copies of real-life tracks - Suzuka, Monza, and the two Thunderbolt tracks - and the other 5 are fictional, featuring mountains, coasts, tunnels and bridges), how many bots you want to play against, and their difficulty. When you have selected everything, press Start. In the race, you control the car with WASD. By pressing C you can switch POVs, and can click drag the mouse to look around in 3rd person. But the most interesting part comes when you press E, which opens the physics tuner where you can change the car's parameters (or just load ready presets).

I hope you like this game, and merry early Christmas!


P.S. please do check out my other projects, and I would be really happy to receive some feedback about VectorChase outside the competition, since this is a long-term project. You can reach me by email oleg.ryzhov@proton.me or by leaving comments on this project.
