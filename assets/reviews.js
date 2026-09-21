/* The written reviews. Prose verbatim from original/, bar two spellings. */

const REVIEWS = {
  armoredcore6: {
    verdictLine: 'Mech combat where keyboard and mouse actually works',
    facts: [['Developer', 'FromSoftware'], ['Release', 'August 2023'], ['Genre', 'Mech Action'], ['Focus', 'Solo + PvP']],
    axes: {
      h: `Movement is the game. The combat uses predictive shooting, so the game calculates where you'll be and fires there. You beat it by flying in circles or zigzagging to break the prediction. Tetrapods can hover and strafe in tight circles. Lighter builds quick boost diagonally and shift momentum constantly. You're managing energy, handling four weapons simultaneously, and fighting in three dimensions. Standing still gets you killed. Keyboard and mouse actually work for this, which is rare for a FromSoft game.`,
      u: `Build choice changes how you play. Reverse joint legs turn you into an aerial fighter. Tank treads make you a ground fortress. Tetrapods let you hover indefinitely with heavy weapons. Your weapon choices matter too. Pile bunkers force you into melee range. Plasma cannons need charge timing. Weight and energy limits create real constraints. The game lets you sell any part for full price, so experimentation costs nothing.`,
      n: `This is FromSoftware's formula applied to mechs. Learn the pattern, time your responses, manage your resources. The stagger system works like Sekiro's posture but in 3D space. Breaking an enemy's stance opens them up for massive damage. A PvP meta exists after over a year, but build variety still works. The game gets balance patches, but it's a curated experience with known boundaries. The discovery window is closing.`,
      t: `Your piloting shows. Boost management is visible in how you move. Energy awareness shows in when you commit to attacks. Build choices are obvious from how your mech moves and fights. A lightweight build moves completely differently than a tank. Someone who understands mech combat will see your skill immediately. Someone who doesn't won't get why it's impressive. Mastery is visible here.`,
      e: `Boss fights demand adapted builds. Getting S ranks requires near perfect execution. Mistakes matter. Death teaches you the pattern. The game punishes sloppiness and rewards adaptation. The challenge sharpens you through iteration, not through artificial gates or timers.`,
      r: `The pull to return comes from wanting to test new builds or perfect your execution. New game plus exists. The game has three endings that require specific quest choices, so seeing everything means either following a guide or playing through multiple times. Once you've seen the content, return depends on whether you enjoy the core loop. The game doesn't delete your progress or pressure you to log in. It just waits.`,
    },
    journey: [
      `FromSoftware brought Armored Core back after a decade and delivered tight mech combat with real build depth. The game sold 3 million copies by July 2024. Balance patches continue into 2025. The community is active and the execution is polished.`,
      `What stands out is how keyboard and mouse actually work here. The predictive shooting system creates a skill ceiling that rewards movement mastery. Builds matter. Your choices change how you play, not just your damage numbers.`,
    ],
    watch: { href: 'https://www.twitch.tv/collections/jPBebx_HgRdD2g', label: 'Watch the collection' },
    equation: '9H + 8U = Movement Expression Through Build Depth',
    verdict: [
      `Armored Core 6 succeeds because mech control feels skill expressive and build choices have real weight. The high Handling (9) and strong Unlocks (8) create a loop where getting better at piloting opens up new build possibilities, and new builds teach you new movement patterns. The Novelty (6) reflects FromSoft's established formula applied to mechs. Tell (9) means your skill is visible to anyone watching.`,
      `The game respects your time. Master the controls, optimize your build, chase S ranks if you want. The content waits for you. There's no treadmill pushing you to log in.`,
    ],
    callout: { label: 'Reality check', body: `This is a curated action game with known boundaries. Once you've beaten the campaign and experimented with builds, return depends on whether you enjoy perfecting execution or exploring PvP. It's focused mechanical mastery with build expression. If you need endless discovery, this won't sustain you. But if you value moment to moment control and build optimization, this delivers.` },
    pattern: null,
    bestFor: [['Build optimizers', true], ['FromSoft fans', true], ['Solo challengers', true], ['Persistent world hunters', false]],
  },

  vintagestory: {
    verdictLine: 'A voxel survival game that takes its time, and demands you do too',
    facts: [['Developer', 'Anego Studios'], ['Release', '2016'], ['Genre', 'Survival, Sandbox'], ['Multiplayer', 'Yes']],
    axes: {
      h: `Movement is slow and methodical. There's a dash/run mechanic, but it's not really speed. Mining takes forever. Combat feels like an afterthought. The game doesn't want you to go fast, and it shows. You're meant to live in this world, not race through it.`,
      u: `This is where it clicks. Progression isn't "better pickaxe." It's learning actual skills. Knapping. Clay chemistry. Metallurgy. Crop breeding. Mechanical power. Every unlock changes what you can do, not just how fast you do it. Progression is horizontal, deep, and earned.`,
      n: `The game refuses to be solved. Geology works like actual geology. Climate matters. Temporal storms are a real threat you have to learn. Hundreds of hours in, people are still finding new interactions and arguing about optimal strategies. The systems don't flatten out.`,
      t: `Your base is your resume. The windmill. The forge. The crop rotation. Someone who understands the game will see it immediately. Someone who doesn't won't get why it's impressive. Mastery is quiet here. No damage meters, no flashy plays. Just competence expressed through infrastructure.`,
      e: `Mistakes matter. Death is information. Knowledge reduces danger but doesn't eliminate it. Winter will kill you if you're not ready. The game punishes sloppiness but rewards preparation. It's friction that sharpens you, not time gates or fake difficulty.`,
      r: `The pull to return is curiosity-driven. Testing theories. Attempting what failed. Trying different approaches. No external schedules pushing you to log in. No social structures creating obligation. The game waits for you without penalty.`,
    },
    journey: [
      `This game is being actively played and streamed. Sessions are documented as the learning process unfolds, testing systems, failing experiments, and discovering what works. The playlist below captures the full progression from early confusion to developing competence.`,
      `Each stream is a session of problem-solving and adaptation. No edited highlights, no post-commentary. Just real-time learning, mistakes included.`,
    ],
    watch: { href: 'https://www.youtube.com/playlist?list=PLloFxaqH5iwLZvM1OO7srG2-zEahLYjaZ', label: 'Watch the playlist' },
    equation: '9U + 10N + 8E = Sustainable Depth',
    verdict: [
      `Vintage Story is a game about systems mastery, not reflexes. The low Handling score (3) might turn away action-focused players, but if you're hunting for a game that respects your intelligence and rewards long-term engagement, this delivers.`,
    ],
    callout: { label: 'Warning', body: `This is not a "chill building game." It's demanding, occasionally punishing, and absolutely unwilling to hold your hand. But if you're tired of games that explain everything and exhaust their possibilities in 20 hours, Vintage Story might be exactly what you're hunting for.` },
    pattern: { label: 'Low H + High U', body: 'Slow controls might frustrate before depth hooks you. Push through the first few hours.' },
    bestFor: [['Systems thinkers', true], ['Patient learners', true], ['Long-term projects', true], ['Fast action seekers', false]],
  },

  warcraft: {
    verdictLine: 'Competent content production masquerading as an MMO',
    facts: [['Developer', 'Blizzard Entertainment'], ['Release', '2004'], ['Genre', 'MMORPG'], ['Focus', 'Hunter Class']],
    axes: {
      h: `Tab targeting with a global cooldown. Movement doesn't matter in most content. You W key around. The skill check is learning you can use the mouse to strafe. Standing in the right spot matters more than how you got there. The skill ceiling is understanding mechanics and executing a rotation, not controlling your character. Hunters are considered an agility class, but there's nothing agile about it. Combat feels like playing a spreadsheet with a visual overlay.`,
      u: `You pick ability builds to make your class feel complete. You don't get your entire kit until endgame. The most impactful thing talents do is toggle whether an ability hits one or multiple targets. They gatekeep basic tools like interrupts and defensives behind point investment. The choices don't matter because builds are preset for all content. Min max math determines optimal paths. Even when alternatives exist, meta and social pressure eliminate them. The game relies on borrowed power. Next expansion deletes half your buttons and you start over.`,
      n: `The game changes constantly. Resim every patch because they tweaked some coefficient. You're not discovering systems, you're updating spreadsheets. The theorycrafting is real work. Building profiles, fixing sim bugs, optimizing for your environment. Then class design creates mechanics that generate problems. Your toolkit pulls through walls or your optimal rotation conflicts with fight design. The meta wins even when it's wrong.`,
      t: `Meters show damage output. Parse rankings show who got favourable conditions and proper support. Numbers don't tell you who actually understands their class. An observer can't see mastery. The tells exist somewhere in logs on a third party site. Personal style doesn't exist.`,
      e: `Mythic raiding and high keys are the challenge the game offers. One mistake can wipe the raid. Executing perfectly under pressure tests your limits. Parsing well requires favourable RNG, gaming the fight mechanics, outgearing the content, and hoping your raid doesn't ruin your opportunities with bad positioning or wipe mechanics. The edge exists, but it's gated behind scheduled raid times, weekly lockouts, social sanity and luck.`,
      r: `Social bonds pull you back. Raid nights. Guild commitments. Your group needs you for their key. FOMO from weekly lockouts and seasonal time gates. Limited play time creates urgency. The game creates obligation, not curiosity. You return because others expect you, because you'll fall behind, because your guild needs a body. Not because you're hunting for answers or driven to explore.`,
    },
    journey: [
      `Twenty years of Hunter across Vanilla, TBC, Wrath, and every expansion since. From building spreadsheets to optimize gear to writing SimulationCraft profiles and fixing engine bugs up through Legion. Chasing BiS (BS). Guild drama, roster boss, server transfers. The game changed. The class changed. The core loop stayed remarkably similar.`,
      `Thousands of hours raiding, parsing, grinding, and optimizing for marginal gains that got deleted next patch anyway. World of Warcraft is competent content production. It's polished, it functions, it delivers scheduled content. But it's not game design advancement.`,
    ],
    watch: { href: 'https://www.youtube.com/@JademCian', label: 'Watch the channel' },
    equation: '6E + 7R = Scheduled Treadmill',
    verdict: [
      `World of Warcraft Hunter delivers if you value social structure and scheduled challenge over personal discovery. The low Handling (1) and Novelty (3) scores reflect a game that's been solved and doesn't reward skill. The mediocre Edge (6) gets tainted by RNG and gear grind. The strong Return (7) comes from social obligation through FOMO and commitment, not curiosity.`,
      `The community cultivates hierarchies over skill. Posturing over competence. Show up on time, follow the meta, don't question leadership. That's the culture the game design enables.`,
    ],
    callout: { label: 'Reality check', body: `If you need scheduled raids and gear treadmills to log in, that's what this game does best. If you're hunting for emergent gameplay, skill expression through controls, or systems that reward curiosity, you're in the wrong place. This is a theme park MMO built around scheduled group content, gear progression, and executing learned rotations.` },
    pattern: { label: 'Low H + Low N', body: `If you need dynamic combat or discovery, this won't deliver. WoW is about execution, not exploration.` },
    bestFor: [['Social raiders', true], ['Scheduled players', true], ['Optimization lovers', true], ['Hunters', false]],
  },
};