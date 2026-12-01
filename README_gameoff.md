Hi!

I'm Oleg, a solo teenage JavaScript game hobbyist and this is my GitHub Game-Off 2026 (SHIFT) project. (Also it's my first time participating in a coding competition.)

**The Backstory**

To be honest, this was not supposed to be my Game-Off submission. Let me elaborate. When the competition had just begun, I had a very ambitious idea for the theme of "shift" - a 2D platformer where you can press [shift] to go 500 years into the future, turning the city you were navigating into an apocalyptic landscape. All enemies would be eliminated in this other dimension, but navigation is by no means easier (quite the opposite actually). You can see the unfinished version of this "game" (if you can call it that) in my game-off-2026-shift repository. Because of my busy schedule (and questionable task prioritization), by the middle of the month I had accomplished basic platformer movement and block collisions. That in turn crashed my motivation and I ultimately gave up on the project.

**The Final Hope**

I hope that title was at least somewhat epic. Anyways, at the beginning of the month I also started a vibe-coded project named VectorChase - a 3D 1st/3rd POV racing game where you can tune the car's physics (power output, friction coefficient, mass distribution, etc.) real-time in order to attack the upcoming turn in the best way possible. In order to achieve this ambitious goal, I started absolutely min-maxing my free Claude tier on Sonnet 5.5 (Medium) three times a day. As a result, the game was born and will continue thriving, hopefully for a very long time. You can also read the game documentation in the actual README.md file. Now, I could just say that this was my idea all along and that the whole interpretation of "shift" for me was my dynamic tuner, but I'm an honest individual. It is really a great coincidence that VectorChase's main dynamic and theme is associated with the word "shift".

**About AI Use**

Well, not much to say here. This project is completely vibe coded. I would not be able to make something as complex in three lifespans of an Aldabra turtle. The best thing I have ever made by myself was a 2D arena shooter named ShapeDodge (check out the repo at oleg-ryzhov/ShapeDodge and the hosted web app at shapedodge-game.netlify.app, I really want some visitors :D). Back to the topic - all code (and the README.md file) was written completely by Claude Sonnet 5.5 in Medium effort. However, every design decision was made exclusively by me, and the LLM was used as just a tool. If AI use is against the competition's policy, please let me know - AI overview told me that it's fine.

**How to Play My Game**

Unlike most participants in those types of competitions (sourced from last year's Game-Off submissions), my games are actually playable in a web browser. Unlike my other projects, VectorChase requires Node.js to run, meaning it's a little bit more complicated to run locally (read README.md for details), which is why this game is hosted live on vector-chase.netlify.app.

**Quick Guide for New Players**

When you first enter the game, write your preferred username and press Register. At the moment there is no supabase connection, so all usernames are stored locally. After you have registered, you can select your skin in the Garage (I personally think Aurora and Inferno are the best ones but see for yourself). Next, choose the map you want to play (2 maps are copies of real-life tracks - Suzuka and Monza - and the other 7 are fictional, including 5 landscape maps with mountains, coasts, tunnels and bridges), how many bots you want to play against, and their difficulty. When you have selected everything, press Start.
In the race, you control the car with WASD. By pressing C you can switch POVs, and can click drag the mouse to look around in 3rd person. But he most interesting part comes when you press E, which opens the physics tuner where you can change the car's parameters (or just load ready presets).

I hope you like this game, 
