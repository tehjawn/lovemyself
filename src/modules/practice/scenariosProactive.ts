import type { ScenarioChain } from "./types";

/**
 * Proactive scenarios where YOU initiate the conversation:
 * voicing a desire, asking for closeness or help, setting bandwidth ahead of time,
 * expressing appreciation, or advocating for yourself before friction ever builds.
 * Turn 1 uses `initiating: true` so the user opens the moment first.
 */
export const PROACTIVE_SCENARIOS: ScenarioChain[] = [
  // ==================== 1. DIRECTNESS (IN-PERSON) ====================
  {
    id: "asking-for-more-closeness",
    title: "Asking for More Quality Time",
    dimension: "direct_expression",
    dimensionLabel: "Directness",
    durationLabel: "3 turns · ~1 min",
    hook: "You've been missing unhurried time together and want to bring it up warmly without sounding like a complaint.",
    format: "scene",
    proactive: true,
    featured: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        initiating: true,
        context:
          "Sunday afternoon. Things are quiet and relaxed on the couch. Lately most of your time together has been logistics and scrolling side by side, and you want real, unhurried time with them.",
        speakerLine: "",
        choices: [
          {
            id: "a",
            label:
              '"I\'ve been missing us lately - could we put a phone-free dinner or walk on the calendar this week?"',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They look up and soften: "Honestly, me too. Weeks have been flying by. What night looks good?"',
            insight:
              "Leading with warmth and a clear wish invites closeness instead of triggering defensiveness.",
            nextNodeId: "t2-warm",
          },
          {
            id: "b",
            label:
              '"Sorry if this is annoying, I know we\'re both super busy, I just kind of miss hanging out a little."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              'They glance over, a bit puzzled: "Wait, why are you apologizing? Are you upset with me?"',
            insight:
              "Apologizing for a completely normal desire can make a warm wish sound heavier than it is.",
            nextNodeId: "t2-caught",
          },
          {
            id: "c",
            label: '"We basically just feel like roommates lately."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'Their shoulders tense: "Ouch. We literally spent all weekend together - what more do you want?"',
            insight:
              "Framing a longing as a verdict makes them defend their effort instead of hearing your wish.",
            nextNodeId: "t2-caught",
          },
        ],
      },
      {
        id: "t2-warm",
        stepNumber: 2,
        context: "They pull out their calendar, eager to make space, though this week is genuinely packed.",
        speakerLine:
          '"Thursday is slammed for me, and Friday I\'m wiped - would Saturday afternoon work if we turn phones off?"',
        choices: [
          {
            id: "a",
            label: '"Oh, don\'t stress about it if you\'re busy - we can just skip it."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              '"Wait, no, I actually want to - don\'t brush it off right after bringing it up!"',
            insight:
              "Retreating the moment scheduling takes one adjustment teaches yourself that your wants are inconvenient.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label:
              '"Saturday afternoon sounds really good. Let\'s grab coffee and take a slow walk by the park."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They smile and tap it in: "Locked in. I\'m genuinely looking forward to that."',
            insight:
              "Letting a real ask turn into a concrete plan makes both people feel chosen.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"See, this is what I mean - we\'re always pushing it to the weekend."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'The warmth dips: "I\'m literally trying to find time that works for both of us."',
            insight:
              "Don't punish someone while they're actively moving toward what you asked for.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t2-caught",
        stepNumber: 2,
        context: "They pause, slightly stung, thinking they might have let you down without noticing.",
        speakerLine:
          '"Wait - have I been dropping the ball? I thought things have been pretty good between us."',
        choices: [
          {
            id: "a",
            label: '"Never mind, I shouldn\'t have brought it up. Things are totally fine."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              "They drop it awkwardly, and your wish stays unspoken for another month.",
            insight:
              "Backtracking to smooth over a tiny ripple leaves your real need stranded.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"I just feel like I\'m the only one who ever thinks about planning dates."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'They pull back defensively: "That\'s not fair - I planned last month\'s trip."',
            insight:
              "Turning a desire into scorekeeping shifts the room from teamwork to courtroom.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label:
              '"You haven\'t done anything wrong at all. I genuinely love being with you - I just want one slow, phone-free evening together this week."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They visibly exhale and smile: "Oh, got it - I\'d love that too. Let\'s pick a night."',
            insight:
              "Separating 'I want more of you' from 'you failed me' melts defensiveness instantly.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t3",
        stepNumber: 3,
        context: "You have a real plan on the books. They lean over warmly.",
        speakerLine: '"I\'m really glad you said something instead of keeping that to yourself."',
        choices: [
          {
            id: "a",
            label: '"Me too - it feels good to just ask plainly."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              "The room feels noticeably lighter and closer for the rest of the evening.",
            insight:
              "Receiving warmth after a vulnerable ask rewires your nervous system to trust speaking up.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"Yeah, well, hopefully we actually stick to it."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              "A small pinch of cynicism cools the closeness you just created.",
            insight:
              "Let good moments land without bracing for disappointment in advance.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: '"Sorry again if I made it awkward for a second!"',
            quality: "mixed",
            points: 50,
            partnerReaction:
              'They laugh gently: "Zero awkwardness. Seriously, you don\'t have to apologize for wanting time with me."',
            insight:
              "Let a clean yes stand without wrapping it in a final apology.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },

  // ==================== 2. DIRECTNESS (IN-PERSON) ====================
  {
    id: "naming-what-feels-good",
    title: "Sharing a Personal Desire",
    dimension: "direct_expression",
    dimensionLabel: "Directness",
    durationLabel: "3 turns · ~1 min",
    hook: "You want to ask for a specific kind of closeness or affection you've been shy to voice out loud.",
    format: "scene",
    proactive: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        initiating: true,
        context:
          "A quiet evening at home. Things feel safe and unhurried. You've realized there is a specific kind of physical or emotional closeness you'd love more of, and you usually just hope they guess.",
        speakerLine: "",
        choices: [
          {
            id: "a",
            label:
              '"Random, slightly vulnerable thing - I really love when we slow down and just hold each other without rushing. I\'d love more of that."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They turn toward you warmly: "I love that you told me that. Honestly, knowing what lights you up helps so much."',
            insight:
              "Naming what you enjoy plainly gives the other person an easy map to love you well.",
            nextNodeId: "t2-open",
          },
          {
            id: "b",
            label: '"Do you ever feel like we rush through affection sometimes?"',
            quality: "mixed",
            points: 50,
            partnerReaction:
              'They pause cautiously: "Uh, maybe? Have I been rushing you?"',
            insight:
              "Hinting through a rhetorical question can sound like a subtle test instead of an invitation.",
            nextNodeId: "t2-unsure",
          },
          {
            id: "c",
            label: 'Say nothing and hope they pick up on your body language later.',
            quality: "reactive",
            points: 0,
            partnerReaction:
              "The evening stays pleasant, though you quietly feel a little unseen.",
            insight:
              "Expecting mind-reading protects you from ten seconds of vulnerability at the cost of real intimacy.",
            nextNodeId: "t2-unsure",
          },
        ],
      },
      {
        id: "t2-open",
        stepNumber: 2,
        context: "They look genuinely curious and want to understand what feels best to you.",
        speakerLine: '"What helps you feel most relaxed and close when we\'re together?"',
        choices: [
          {
            id: "a",
            label: '"Oh, I don\'t know, whatever you like is great too."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              'They smile gently: "I really am asking about you - take up the space."',
            insight:
              "When someone asks what you want, resist the reflex to hand the mic straight back.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label:
              '"Taking a few unhurried minutes with no distractions - and I\'d love to hear what feels really good for you too."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They smile brightly: "That feels so easy and good. Here\'s something I love too..."',
            insight:
              "Sharing your preference and inviting theirs turns desire into a relaxed two-way conversation.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"Honestly, it\'s hard to say without feeling high-maintenance."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              "The conversation shifts from closeness to them having to convince you that you're not a burden.",
            insight:
              "Having preferences doesn't make you high-maintenance - it makes you knowable.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t2-unsure",
        stepNumber: 2,
        context: "They look a little worried they've been missing signals or doing something wrong.",
        speakerLine: '"Hey, be honest with me - have I been doing something that felt off?"',
        choices: [
          {
            id: "a",
            label:
              '"Not off at all - I just realized I\'ve been shy about saying what I really enjoy. Slowing down together feels amazing to me."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'Their shoulders drop right away: "Oh! Thank you for saying that. I really want to know what feels good to you."',
            insight:
              "Framing a desire around what feels good rather than what's missing builds instant safety.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"No, no, everything is great - forget I said anything."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              "They still sense something went unsaid, and the moment closes early.",
            insight:
              "Abandoning your own ask the second they look unsure leaves both people guessing.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"I just wish you\'d notice without me having to spell it out."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'They sigh: "I care about you, I just genuinely can\'t read your mind."',
            insight:
              "Clear words aren't unromantic - they're how real closeness actually happens.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t3",
        stepNumber: 3,
        context: "The air feels warm and unhurried between you.",
        speakerLine: '"Keep telling me things like that anytime, okay?"',
        choices: [
          {
            id: "a",
            label: '"Deal - it was way less scary to say out loud than it felt in my head."',
            quality: "grounded",
            points: 100,
            partnerReaction: "They laugh warmly and pull you closer.",
            insight:
              "Naming the relief reinforces that honest desire brings people closer, not apart.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"Sure, if I work up the nerve again."',
            quality: "mixed",
            points: 50,
            partnerReaction: "Warm enough, though a small wall stays up.",
            insight:
              "You already worked up the nerve once - let yourself feel that quiet win.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: 'Change the subject quickly to what to watch on TV.',
            quality: "reactive",
            points: 0,
            partnerReaction: "The closeness passes by a little faster than it needed to.",
            insight:
              "Staying for five extra seconds of warmth helps intimacy feel natural instead of edgy.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },

  // ==================== 3. DIRECTNESS (TEXT) ====================
  {
    id: "asking-for-help-text",
    title: "Asking for Support First",
    dimension: "direct_expression",
    dimensionLabel: "Directness",
    durationLabel: "3 turns · ~1 min",
    hook: "It's been an exhausting week and you want to ask someone close for real help instead of white-knuckling it solo.",
    format: "text",
    proactive: true,
    featured: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        initiating: true,
        context:
          "Wednesday 6:15 PM. You're drained from a heavy week, groceries are empty, and you still have errands piled up. Your instinct is to push through silently - instead, you text your partner or close friend.",
        speakerLine: "",
        choices: [
          {
            id: "a",
            label:
              '"Hey - rough week over here and I\'m running on empty. Any chance you could grab dinner or run one errand with me tonight?"',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They write back fast: "100% yes. I\'m near the market right now - what sounds good for dinner?"',
            insight:
              "A plain, specific ask makes it effortless for people who love you to show up.",
            nextNodeId: "t2-open",
          },
          {
            id: "b",
            label: '"Ugh, drowning in errands today. Literally zero energy left."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              'They reply: "Ugh I\'m so sorry, hope tonight eases up a bit!"',
            insight:
              "Venting without asking often gets sympathy when what you actually wanted was a hand.",
            nextNodeId: "t2-sympathy",
          },
          {
            id: "c",
            label:
              '"I hate even asking and totally fine if you\'re busy, seriously don\'t worry about it, I\'m just kind of overwhelmed..."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'They text back unsure: "Wait, what do you need? Tell me how I can help!"',
            insight:
              "Wrapping a small ask in four disclaimers makes the other person work harder to guess what helps.",
            nextNodeId: "t2-sympathy",
          },
        ],
      },
      {
        id: "t2-open",
        stepNumber: 2,
        context: "They're genuinely happy to step in and want to know what would actually take weight off you.",
        speakerLine: '"Totally got you. Want me to pick up Thai food on my way over?"',
        choices: [
          {
            id: "a",
            label: '"Wait no, you don\'t have to spend money or go out of your way - I can just make toast."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              '"Let me do something nice for you! Seriously, I\'m already passing right by it."',
            insight:
              "Swatting away help right after asking keeps you stuck in hyper-independence.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label:
              '"That would honestly feel like a huge relief. Pad see ew if they have it - thank you so much."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              '"On it. Put your feet up, see you in 20."',
            insight:
              "Accepting care cleanly lets the other person feel genuinely useful and close to you.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"Sure, if you\'re really, truly sure you don\'t mind."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              '"I offered because I want to! Sending you food either way."',
            insight:
              "Trusting someone's yes means taking them at their word the first time.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t2-sympathy",
        stepNumber: 2,
        context: "They're warm, just waiting to hear what would actually help you tonight.",
        speakerLine: '"Sounds like a lot - is there anything I can take off your plate tonight?"',
        choices: [
          {
            id: "a",
            label: '"No, I\'ll manage - just wanted to vent for a second."',
            quality: "reactive",
            points: 0,
            partnerReaction: "You stay solo with the full pile even though help was right there.",
            insight:
              "Turning down an open hand out of habit keeps exhaustion louder than connection.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label:
              '"Actually yes - if you could pick up dinner on your way over, that would take a huge weight off."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              '"Easy. Grabbing it now - exhale for a bit, I\'ve got tonight."',
            insight:
              "Naming one concrete task turns vague overwhelm into instant relief.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"Maybe dinner? Only if it\'s zero trouble though."',
            quality: "mixed",
            points: 50,
            partnerReaction: '"Zero trouble. Tell me what you want!"',
            insight:
              "A direct ask with a warm thank-you feels much lighter than an apologetic maybe.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t3",
        stepNumber: 3,
        context: "They drop off warm food and check in before heading out or sitting down with you.",
        speakerLine: '"All set. Glad you texted instead of trying to power through alone."',
        choices: [
          {
            id: "a",
            label: '"I owe you one - I\'ll pay you back and cook next week."',
            quality: "mixed",
            points: 50,
            partnerReaction: '"No scorekeeping needed - I\'m just glad you\'re eating."',
            insight:
              "Care doesn't need an immediate IOU; let generosity breathe before balancing the ledger.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"Thank you so much - I really needed that tonight."',
            quality: "grounded",
            points: 100,
            partnerReaction: '"Anytime. Rest up tonight."',
            insight:
              "Simple gratitude without guilt lets mutual support feel natural and easy.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: '"Sorry for being a mess this week."',
            quality: "reactive",
            points: 0,
            partnerReaction: '"You\'re human, not a mess. Eat while it\'s hot!"',
            insight:
              "Needing support on a heavy week is normal human rhythm, not a flaw to apologize for.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },

  // ==================== 4. AUTONOMY (IN-PERSON) ====================
  {
    id: "proactive-weekend-bandwidth",
    title: "Naming Your Bandwidth Ahead",
    dimension: "autonomy",
    dimensionLabel: "Autonomy",
    durationLabel: "3 turns · ~1 min",
    hook: "Before a packed family weekend or trip, you want to name your need for solo recharge time before resentment ever builds.",
    format: "scene",
    proactive: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        initiating: true,
        context:
          "Thursday evening while packing for a busy three-day family visit. In the past you've pushed through non-stop socializing until you got snappy on Sunday. This time you speak up beforehand.",
        speakerLine: "",
        choices: [
          {
            id: "a",
            label:
              '"I\'m really excited to see everyone this weekend. To stay at my best, I\'d love to take a quiet solo walk Saturday morning for an hour."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They nod easily: "Smart call - Saturday morning is totally open. Take your time."',
            insight:
              "Naming your recharge plan while everyone is calm prevents friction before it even starts.",
            nextNodeId: "t2-receptive",
          },
          {
            id: "b",
            label: '"Just warning you, I\'m probably going to get overstimulated by Saturday."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              'They frown a little: "Oh... are you already dreading going?"',
            insight:
              "Sharing a problem without pairing it with your calm plan can leave the other person bracing.",
            nextNodeId: "t2-worried",
          },
          {
            id: "c",
            label: '"Your family schedules way too much - I can\'t be on for 72 hours straight."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'They stiffen right away: "They\'re just excited to host us. Why start the trip annoyed?"',
            insight:
              "Blaming their family turns a simple personal need into an unnecessary loyalty tug-of-war.",
            nextNodeId: "t2-worried",
          },
        ],
      },
      {
        id: "t2-receptive",
        stepNumber: 2,
        context: "They appreciate the heads-up and check logistics with you.",
        speakerLine: '"Should we let my parents know ahead of time, or just mention it Saturday morning?"',
        choices: [
          {
            id: "a",
            label: '"Actually, if it\'s going to look rude to your parents, I can just power through."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              '"No, they won\'t mind at all - I\'d way rather you feel rested than burnt out."',
            insight:
              "Hold your gentle boundary even when someone asks a normal practical question about it.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label:
              '"Just casually Saturday morning works great - I\'ll say I\'m grabbing a coffee and getting some fresh air before brunch."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              '"Easy and totally normal. Maybe I\'ll even take a quiet break Sunday afternoon too."',
            insight:
              "Keeping a boundary light and matter-of-fact makes it easy for everyone else to relax around it.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"Tell them not to take it personally or make a big deal out of it."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              "Pre-emptively defending a tiny walk makes it feel bigger and tenser than it is.",
            insight:
              "A calm boundary needs very little explanation; over-defending creates the tension you're trying to avoid.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t2-worried",
        stepNumber: 2,
        context: "They pause with a folded sweater, worried you don't actually want to come.",
        speakerLine: '"Wait - do you even want to go this weekend?"',
        choices: [
          {
            id: "a",
            label:
              '"I really do want to be there with you. Taking an hour to recharge Saturday morning is just how I stay warm and present with everyone."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They relax right away: "That makes total sense. Saturday morning is all yours."',
            insight:
              "Pairing warmth ('I want to be there') with clarity ('here's how I stay steady') dissolves worry fast.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"Of course I do! Forget it, I don\'t need alone time."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              "You smooth over Thursday night, only to hit Sunday afternoon running on fumes.",
            insight:
              "Sacrificing your bandwidth to reassure someone usually shows up later as quiet resentment.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"It\'s not about not wanting to go - it\'s just exhausting every time."',
            quality: "reactive",
            points: 0,
            partnerReaction: "The mood stays heavy while you finish packing.",
            insight:
              "Focus on the small adjustment that helps instead of rehashing past exhaustion.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t3",
        stepNumber: 3,
        context: "Saturday morning arrives. You're lacing up your shoes and their mom warmly offers to come along.",
        speakerLine: '"Oh, heading out for a walk? Want some company?"',
        choices: [
          {
            id: "a",
            label:
              '"That\'s so sweet - I\'m actually sneaking in a quiet solo reset before brunch, and I\'d love to walk with you later this afternoon!"',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'She smiles warmly: "Oh lovely, enjoy the quiet! See you at brunch."',
            insight:
              "Warmth plus a clean yes-for-later lets you protect your solitude without a trace of guilt.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"Sure, come on!" (quietly giving up your only hour alone)',
            quality: "mixed",
            points: 50,
            partnerReaction:
              "A pleasant walk, though your social battery never actually gets to refill.",
            insight:
              "Notice how automatic people-pleasing can undo a boundary you already thoughtfully set.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: '"No, I really need to be alone right now."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              "She steps back looking slightly awkward, even though your need itself was totally fair.",
            insight:
              "You can be completely firm and still keep a gentle, welcoming tone.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },

  // ==================== 5. DIRECTNESS (TEXT) ====================
  {
    id: "where-we-stand-text",
    title: "Saying Where You Stand",
    dimension: "direct_expression",
    dimensionLabel: "Directness",
    durationLabel: "3 turns · ~1 min",
    hook: "You've genuinely enjoyed seeing someone over the past month and want to share your interest plainly instead of playing it cool.",
    format: "text",
    proactive: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        initiating: true,
        context:
          "Morning after a fourth great date. Your old reflex is to stay guarded or wait for them to name feelings first. Today you decide to be clear and relaxed about your interest.",
        speakerLine: "",
        choices: [
          {
            id: "a",
            label:
              '"Had such a good time last night. Just wanted to say I\'ve really been enjoying getting to know you and would love to keep seeing where this goes."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They reply warmly a few minutes later: "This made my morning. I\'ve really been enjoying this too."',
            insight:
              "Direct, unhurried warmth is magnetic - it takes all the guesswork out without adding pressure.",
            nextNodeId: "t2-warm",
          },
          {
            id: "b",
            label: '"So... what are we? Just want to make sure I\'m not wasting my time."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'Long pause before they reply: "Whoa, I definitely like you - just feels like a sudden interrogation."',
            insight:
              "Asking from anxiety puts the other person on the spot instead of sharing your own truth first.",
            nextNodeId: "t2-cautious",
          },
          {
            id: "c",
            label: '"Last night was fun! Haha anyway hope your week is good."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              '"Haha yeah super fun! Have a good week." (Both of you keep playing it slightly cool.)',
            insight:
              "Hiding genuine interest behind casual banter keeps things safe, though it also keeps them vague.",
            nextNodeId: "t2-cautious",
          },
        ],
      },
      {
        id: "t2-warm",
        stepNumber: 2,
        context: "The openness lands well, and they check in on pace.",
        speakerLine:
          '"Honestly I like how straightforward you are. Are you thinking we just focus on seeing each other for now?"',
        choices: [
          {
            id: "a",
            label: '"Whatever you want is totally fine with me, no pressure at all!"',
            quality: "mixed",
            points: 50,
            partnerReaction:
              '"Haha I\'m asking what YOU want too - tell me honestly!"',
            insight:
              "Being easygoing doesn't mean hiding your own preference when someone invites it.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label:
              '"Yeah, I\'d really like that - no rush to label everything, just enjoying focusing on us."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              '"Same here. Feels really good to be on the same page. Dinner Thursday?"',
            insight:
              "Clear, grounded honesty creates mutual clarity without urgency or games.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"I mean, are you still talking to other people?"',
            quality: "reactive",
            points: 0,
            partnerReaction:
              "The warm tone shifts slightly guarded as suspicion replaces curiosity.",
            insight:
              "State what you want first rather than fishing for reassurance through a sharp question.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t2-cautious",
        stepNumber: 2,
        context: "They reply honestly, liking you while wanting an unhurried pace.",
        speakerLine:
          '"I really like spending time with you - I just like taking things steady and not rushing."',
        choices: [
          {
            id: "a",
            label:
              '"Totally respect that - steady feels good to me too. I just prefer being honest when I\'m into someone instead of playing games."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              '"Really appreciate that. Honestly it\'s refreshing. Free this weekend?"',
            insight:
              "Holding both your openness and calm composure builds immediate trust.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"Okay cool, I wasn\'t trying to rush anything anyway." (pulls back coldly)',
            quality: "reactive",
            points: 0,
            partnerReaction:
              "The text thread cools down as armor goes right back up.",
            insight:
              "Retreating into cool distance the moment someone moves steadily turns clarity into a standoff.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"Sorry if that came on too strong! I didn\'t mean to freak you out."',
            quality: "mixed",
            points: 50,
            partnerReaction: '"Not freaked out at all! You\'re totally fine."',
            insight:
              "Expressing simple interest isn't 'too strong' - you don't need to apologize for honesty.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t3",
        stepNumber: 3,
        context: "They suggest getting together later this week.",
        speakerLine: '"Want to cook dinner together Friday night?"',
        choices: [
          {
            id: "a",
            label: '"Sounds great - I\'ll bring something good to drink. Looking forward to it."',
            quality: "grounded",
            points: 100,
            partnerReaction: '"Can\'t wait. See you Friday!"',
            insight:
              "Matching clear warmth with simple enthusiasm keeps new connections grounded and fun.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: 'Wait three hours before replying so you don\'t seem too eager.',
            quality: "reactive",
            points: 0,
            partnerReaction:
              "You spend three hours watching the clock instead of enjoying a good moment.",
            insight:
              "Genuine calm doesn't need artificial delays to feel self-respecting.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: '"Sure, if you\'re still up for it by then!"',
            quality: "mixed",
            points: 50,
            partnerReaction: '"Haha of course I will be."',
            insight:
              "Let an invitation land as a real yes without bracing for it to disappear.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },

  // ==================== 6. REPAIR (TEXT) ====================
  {
    id: "reconnecting-after-drift",
    title: "Reaching Out After Drift",
    dimension: "repair",
    dimensionLabel: "Repair",
    durationLabel: "3 turns · ~1 min",
    hook: "Months have slipped by with a close friend, and you want to reopen the door warmly without guilt or awkwardness.",
    format: "text",
    proactive: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        initiating: true,
        context:
          "You walk past a cafe that reminds you of a good friend you haven't texted in four months. Neither of you is mad - life just got loud, and the silence started feeling awkward to break.",
        speakerLine: "",
        choices: [
          {
            id: "a",
            label:
              '"Hey! Just walked past that coffee spot we liked and thought of you. No need to catch up on everything at once - how\'s life treating you?"',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They reply within an hour: "Ah I was literally thinking about you last week! So good to hear from you."',
            insight:
              "Warm, guilt-free reach-outs make it effortless for someone to step right back in.",
            nextNodeId: "t2-warm",
          },
          {
            id: "b",
            label:
              '"I am the WORST friend ever, I\'m so sorry I disappeared for four months, please don\'t hate me!!"',
            quality: "mixed",
            points: 50,
            partnerReaction:
              '"Haha stop, I don\'t hate you at all! Life has been wild over here too."',
            insight:
              "Heavy guilt shifts the first beat onto them reassuring you instead of simply enjoying hearing from you.",
            nextNodeId: "t2-warm",
          },
          {
            id: "c",
            label: '"Wow, stranger! Guess we both forgot how to text."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'They laugh politely, slightly guarded: "Haha yeah, been slammed lately."',
            insight:
              "Playful jabs about distance can quietly carry a sting you didn't mean to send.",
            nextNodeId: "t2-busy",
          },
        ],
      },
      {
        id: "t2-warm",
        stepNumber: 2,
        context: "They send a warm update about work and life.",
        speakerLine:
          '"It\'s been a whirlwind few months, honestly - I\'ve missed hanging out. We really need to catch up soon!"',
        choices: [
          {
            id: "a",
            label: '"Yes! Definitely soon, let me know whenever you\'re free!"',
            quality: "mixed",
            points: 50,
            partnerReaction:
              '"For sure!" (And another two months quietly slip by without a date.)',
            insight:
              "Leaving plans vague hands the calendar back to busyness; one concrete option makes it real.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label:
              '"Would love that. Want to grab coffee or a quick walk next Sunday morning, or one evening next week?"',
            quality: "grounded",
            points: 100,
            partnerReaction:
              '"Next Sunday morning is wide open - let\'s do 10am at the old spot!"',
            insight:
              "Offering two low-pressure options turns warm intention into an actual afternoon together.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"Only if you actually mean it this time haha."',
            quality: "reactive",
            points: 0,
            partnerReaction: "A light moment gets a tiny unnecessary pinch.",
            insight:
              "Drop old scorecards when someone is warmly opening the door right now.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t2-busy",
        stepNumber: 2,
        context: "They seem genuinely swamped, though still happy to hear from you.",
        speakerLine: '"Things have been nonstop lately - sorry I\'ve been bad at texting too."',
        choices: [
          {
            id: "a",
            label:
              '"Zero apologies needed - life gets loud. Would love to grab a low-key coffee in a couple weeks once your stretch eases up."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              '"You\'re the best. Let\'s aim for the weekend after next - I\'ll put it on my calendar now."',
            insight:
              "Removing pressure gives busy friendships room to breathe and reconnect.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"No worries, I know you\'re always busy."',
            quality: "reactive",
            points: 0,
            partnerReaction: "They sense a subtle barb and hesitate to suggest a date.",
            insight:
              "Keep your tone genuinely light so they feel invited, not subtly scolded.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"Same, I\'ll let you get back to it!"',
            quality: "mixed",
            points: 50,
            partnerReaction: "Friendly, though the conversation wraps before reconnecting.",
            insight:
              "Don't rush off the phone too fast out of fear of taking up space.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t3",
        stepNumber: 3,
        context: "You have a real catch-up on the horizon.",
        speakerLine: '"Honestly really glad you texted today."',
        choices: [
          {
            id: "a",
            label: '"Me too - looking forward to catching up properly."',
            quality: "grounded",
            points: 100,
            partnerReaction: '"Same! See you then."',
            insight:
              "Breaking quiet drift almost always lands warmer than the story your mind told you.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"Promise I won\'t vanish again!"',
            quality: "mixed",
            points: 50,
            partnerReaction: '"No promises needed - we\'re good."',
            insight:
              "Healthy friendships survive quiet seasons without needing heavy vows.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: '"Text me first next time too though!"',
            quality: "reactive",
            points: 0,
            partnerReaction: "Ends a warm reconnection on a slightly prickly note.",
            insight:
              "Taking the first step is a strength, not a debt.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },

  // ==================== 7. REPAIR (IN-PERSON) ====================
  {
    id: "specific-appreciation",
    title: "Saying What They Mean to You",
    dimension: "repair",
    dimensionLabel: "Repair",
    durationLabel: "3 turns · ~1 min",
    hook: "Someone close to you quietly showed up for you lately, and you want to thank them genuinely without deflecting with a joke.",
    format: "scene",
    proactive: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        initiating: true,
        context:
          "Walking back to the car after dinner with a friend or partner who quietly had your back during a stressful month. You rarely slow down to say sincere things out loud without joking it away.",
        speakerLine: "",
        choices: [
          {
            id: "a",
            label:
              '"Hey, before we head back - thank you for how steady you\'ve been for me this month. Having you in my corner really meant a lot."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They slow down and look genuinely touched: "Whoa - thank you for saying that. That honestly means so much."',
            insight:
              "Specific, unhurried appreciation deepens trust faster than almost anything else.",
            nextNodeId: "t2-touched",
          },
          {
            id: "b",
            label: '"You\'re pretty decent to have around, I guess." (nudges playfully)',
            quality: "mixed",
            points: 50,
            partnerReaction:
              'They chuckle: "Gee, high praise!" (The warmth is there, though mostly hidden.)',
            insight:
              "Humor is cozy, yet saying the real thing plainly lets them actually feel seen.",
            nextNodeId: "t2-deflect",
          },
          {
            id: "c",
            label: "Keep walking quietly - they probably already know you appreciate them.",
            quality: "reactive",
            points: 0,
            partnerReaction:
              "The evening ends fine, though a meaningful chance to strengthen your bond passes by.",
            insight:
              "Unspoken gratitude stays invisible; people rarely tire of hearing how they mattered.",
            nextNodeId: "t2-deflect",
          },
        ],
      },
      {
        id: "t2-touched",
        stepNumber: 2,
        context: "They look genuinely moved, maybe a tiny bit shy receiving direct praise.",
        speakerLine: '"Aw, stop - of course I was there for you, it was nothing."',
        choices: [
          {
            id: "a",
            label: '"Haha okay, fair, let\'s get in the car before I get too cheesy."',
            quality: "mixed",
            points: 50,
            partnerReaction: "They laugh, though the tender moment gets cut just a beat short.",
            insight:
              "Resist rushing past sincerity just because it feels slightly tender.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label:
              '"It wasn\'t nothing to me - the way you checked in without trying to fix everything made a huge difference."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They smile softly and nod: "I\'m really glad it helped. Truly."',
            insight:
              "Naming the specific thing they did makes appreciation unforgettable.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"Well, I always feel like I take more than I give."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              "The moment shifts from thanking them into them having to reassure you.",
            insight:
              "Keep appreciation centered on their generosity instead of self-criticism.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t2-deflect",
        stepNumber: 2,
        context: "You reach the car and realize you still have one clean second to say what you actually meant.",
        speakerLine: '"Tonight was really fun. Glad things are starting to calm down for you."',
        choices: [
          {
            id: "a",
            label:
              '"Seriously though - thanks for checking on me so much this past month. It made a rough stretch feel way less lonely."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'Their expression warms immediately: "Always. I\'m really glad you told me that."',
            insight:
              "It's never too late to drop the armor and offer one plain sentence of gratitude.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"Yeah, same! Drive safe!"',
            quality: "mixed",
            points: 50,
            partnerReaction: "A friendly goodbye, with the deeper appreciation left unsaid.",
            insight:
              "Small moments of courage are what turn good relationships into deeply anchored ones.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"Sorry I\'ve been such a drag lately."',
            quality: "reactive",
            points: 0,
            partnerReaction: '"Hey, you weren\'t a drag at all!"',
            insight:
              "Thanking someone for showing up feels way warmer than apologizing for having needed them.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t3",
        stepNumber: 3,
        context: "They give you a warm hug before heading off.",
        speakerLine: '"Seriously made my night. Love you, talk soon."',
        choices: [
          {
            id: "a",
            label: '"Love you too - get home safe."',
            quality: "grounded",
            points: 100,
            partnerReaction: "You drive home feeling grounded, grateful, and noticeably closer.",
            insight:
              "Letting sincere warmth stand simply - no deflection needed - is quiet emotional strength.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"Haha don\'t let it go to your head!"',
            quality: "mixed",
            points: 50,
            partnerReaction: "They grin, though a tiny joke softens the sincerity.",
            insight:
              "Every now and then, let a warm moment stay 100% unjoked.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: '"Text me if you ever need anything, I owe you big time."',
            quality: "reactive",
            points: 0,
            partnerReaction: '"You don\'t owe me anything - we\'re good!"',
            insight:
              "Friendship is a circle, not a tab to settle.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },

  // ==================== 8. OWNERSHIP (IN-PERSON) ====================
  {
    id: "advocating-for-growth",
    title: "Bringing Up Your Growth at Work",
    dimension: "ownership",
    dimensionLabel: "Ownership",
    durationLabel: "3 turns · ~1 min",
    hook: "You've been stepping up quietly for months and want to initiate a calm, direct conversation about scope and next steps.",
    format: "scene",
    proactive: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        initiating: true,
        context:
          "Start of your bi-weekly 1:1 with your manager. For six months you've quietly taken on bigger projects, hoping your work would speak for itself. Today you bring it up directly.",
        speakerLine: "",
        choices: [
          {
            id: "a",
            label:
              '"Before we jump into status updates, I\'d love to spend ten minutes talking about my growth here and what it takes to step up to the next level."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They close their Slack window and lean in: "Love that - let\'s make space for it right now."',
            insight:
              "Setting the agenda calmly at the start signals ownership without tension.",
            nextNodeId: "t2-engaged",
          },
          {
            id: "b",
            label:
              '"Um, only if we have extra time at the end, maybe we could touch on career stuff? Totally fine if not."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              '"Sure, if we have a minute!" (Status updates eat all 30 minutes again.)',
            insight:
              "Treating your own growth as an optional leftover almost guarantees it gets bumped.",
            nextNodeId: "t2-vague",
          },
          {
            id: "c",
            label:
              '"Honestly, I\'ve been doing senior-level work for months and nobody seems to notice."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'They bristle slightly: "I do notice your work - let\'s talk calmly about what you\'re thinking."',
            insight:
              "Opening with built-up frustration puts your manager on defense before they hear your case.",
            nextNodeId: "t2-vague",
          },
        ],
      },
      {
        id: "t2-engaged",
        stepNumber: 2,
        context: "They're listening closely and want to hear your perspective.",
        speakerLine: '"Walk me through what you\'re proudest of lately and where you\'re aiming next."',
        choices: [
          {
            id: "a",
            label:
              '"Leading the Q3 rollout and mentoring the two new hires felt really energized for me. I\'d like to work toward Senior in the next cycle - what gaps should I close?"',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They take a note and nod: "Both of those were huge wins. Here\'s the one area that will make your case airtight..."',
            insight:
              "Pairing clear evidence with a forward-looking question makes it easy for leaders to champion you.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"Oh, it was mostly a team effort - I just want to keep being helpful wherever needed."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              '"Always appreciate your humility!" (Your actual impact stays blurry.)',
            insight:
              "You can credit your team and still own your specific contribution cleanly.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"I feel like I\'m already doing more than most people at the next level."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              "Comparing yourself to teammates pulls focus away from your own strengths.",
            insight:
              "Anchor your case in your own impact rather than measuring yourself against peers.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t2-vague",
        stepNumber: 2,
        context: "They offer a friendly, slightly vague response without clear milestones.",
        speakerLine: '"You\'re doing awesome - keep it up and let\'s revisit this next quarter."',
        choices: [
          {
            id: "a",
            label: '"Sounds good, thanks!" (leaves with zero concrete criteria)',
            quality: "mixed",
            points: 50,
            partnerReaction:
              "The meeting ends pleasantly, though you still have no idea what actually counts.",
            insight:
              "Polite agreement with a vague answer leaves you guessing for another three months.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label:
              '"I appreciate that. To make next quarter productive, could we write down two specific milestones that would make it a clear yes?"',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They respect the clarity right away: "Fair ask. Let\'s jot down two concrete goals right now."',
            insight:
              "Calmly turning praise into concrete milestones is self-advocacy at its best.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"That\'s what we said last quarter too."',
            quality: "reactive",
            points: 0,
            partnerReaction: "Tension rises right as you need them aligned on your side.",
            insight:
              "Ask for the concrete next step directly instead of landing a sharp jab.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t3",
        stepNumber: 3,
        context: "You now have two clear goals written down together.",
        speakerLine: '"How does checking back on these in six weeks feel?"',
        choices: [
          {
            id: "a",
            label:
              '"Perfect - I\'ll send a quick recap note today and put a six-week check-in on our calendar."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              '"Love how proactive you are. Excited to back you on this."',
            insight:
              "Following up calmly in writing turns a good conversation into real momentum.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"Whatever works for you, no rush."',
            quality: "mixed",
            points: 50,
            partnerReaction: "The check-in slips off the calendar when things get busy.",
            insight:
              "Owning the follow-up is quiet, respectful leadership of your own path.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: '"Great, as long as the goalposts don\'t move."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              "Adds a sour note right after you got exactly the alignment you wanted.",
            insight:
              "Once you have clear agreements, step forward with calm confidence.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },
];
