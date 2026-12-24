import type { ScenarioChain } from "./types";
import { EXTRA_SCENARIOS_A } from "./scenariosExtraA";
import { EXTRA_SCENARIOS_B } from "./scenariosExtraB";

export const FEATURED_SCENARIOS: ScenarioChain[] = [
  {
    id: "kitchen-comment",
    title: "The Kitchen Comment",
    dimension: "non_reactive",
    dimensionLabel: "Non-Reactive",
    durationLabel: "3 turns · ~1 min",
    hook: "A casual comment about the dishes feels like criticism after a long day.",
    featured: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        context:
          "7:30 PM. You just finished a tiring workday. Your partner walks into the kitchen and glances at the sink.",
        speakerLine: '"Hey, the pans from lunch are still in the sink."',
        choices: [
          {
            id: "a",
            label: '"I\'ve been in meetings all day - you could have washed them too."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'They stiffen: "I wasn\'t attacking you. Why does everything turn into keeping score?"',
            insight:
              "Shooting back turns an everyday comment into an argument neither of you wanted.",
            nextNodeId: "t2-tense",
          },
          {
            id: "b",
            label: '"Sorry, I know I\'m messy. I\'ll do it right now." (tight jaw)',
            quality: "mixed",
            points: 50,
            partnerReaction:
              'They pause: "Wait, are you mad at me? I was just mentioning it before I start cooking."',
            insight:
              "Over-apologizing while feeling stung leaves quiet tension hanging in the room.",
            nextNodeId: "t2-tense",
          },
          {
            id: "c",
            label: '"Got it - need space to cook? I can clear those in two minutes."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They relax immediately: "Thanks, yeah - I was about to chop veggies. Long day?"',
            insight:
              "Assuming neutral intent keeps you calm and prevents unnecessary friction.",
            nextNodeId: "t2-calm",
          },
        ],
      },
      {
        id: "t2-tense",
        stepNumber: 2,
        context: "There's a slight edge in the room now. Your chest feels tight.",
        speakerLine: '"I just wanted room to make dinner. I didn\'t mean it as a dig."',
        choices: [
          {
            id: "a",
            label: '"Well, your tone definitely sounded like one."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'They sigh and step back from the counter. "Forget it, I\'ll just order food."',
            insight: "Insisting you know what they really meant keeps both of you defensive.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label:
              '"You\'re right - I\'m wiped out and took it personally when you just needed space to cook. My bad."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'Their shoulders drop: "Totally get it. Want to sit for five minutes while I get started?"',
            insight: "Owning that you misread their tone melts tension in one sentence.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: "Say nothing and scrub the pans loudly.",
            quality: "reactive",
            points: 0,
            partnerReaction: "Heavy silence fills the kitchen for the next 20 minutes.",
            insight: "Doing the chore angrily still broadcasts resentment.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t2-calm",
        stepNumber: 2,
        context: "You clear the sink. They gently bring up a recurring frustration.",
        speakerLine:
          '"Actually, when dishes sit all afternoon it stresses me out a bit before dinner."',
        choices: [
          {
            id: "a",
            label:
              '"Makes sense - having a clear counter before cooking would help a lot. I\'ll clear it by 6."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They smile: "Yeah, that would honestly help a ton. Thank you."',
            insight:
              "Acknowledging what they need before answering shows you heard them without getting defensive.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"I mean, sometimes I genuinely don\'t have five minutes between calls."',
            quality: "mixed",
            points: 50,
            partnerReaction:
              'They nod slowly: "I know you\'re busy - I just feel like I end up clearing it most evenings."',
            insight:
              "Leading with excuses before acknowledging their frustration can feel dismissive.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"You leave mugs out too, though."',
            quality: "reactive",
            points: 0,
            partnerReaction: 'They frown: "That\'s not what we\'re talking about right now."',
            insight: "Pointing back at their habits derails an easy conversation.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t3",
        stepNumber: 3,
        context: "Half an hour later, you're sitting down to eat. One small moment sets the tone for the rest of the night.",
        speakerLine: '"How are we doing? Everything okay?"',
        choices: [
          {
            id: "a",
            label: '"Yeah, we\'re good. Thanks for just telling me - I appreciate it."',
            quality: "grounded",
            points: 100,
            partnerReaction: "Warmth returns right away. You eat together relaxed and close.",
            insight: "Appreciating honest feedback makes everyday talks feel safe.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"I\'m fine." (scrolls phone)',
            quality: "reactive",
            points: 0,
            partnerReaction: "The rest of the evening stays slightly cool and guarded.",
            insight: "A flat 'I'm fine' leaves quiet distance hanging between you.",
            nextNodeId: null,
          },
          {
            id: "c",
            label:
              '"A little tired, still unwinding - give me ten minutes and I\'ll be fully here."',
            quality: "grounded",
            points: 100,
            partnerReaction: '"Take your time - I\'ll pour us some water."',
            insight: "Honest self-awareness beats pretending you're fine or pulling away.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },

  {
    id: "cold-morning-after",
    title: "The Cold Morning After",
    dimension: "repair",
    dimensionLabel: "Repair",
    durationLabel: "3 turns · ~1 min",
    hook: "Tense silence at breakfast after last night's unresolved argument.",
    featured: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        context:
          "8:15 AM. You both went to bed frustrated. Neither of you has spoken yet while making coffee.",
        speakerLine: "(Quiet kitchen. They stare at their mug.)",
        choices: [
          {
            id: "a",
            label: "Wait for them to speak first - they started it last night.",
            quality: "reactive",
            points: 0,
            partnerReaction:
              "Silence stretches past noon. Both of you feel lonelier and more guarded.",
            insight: "Waiting to see who reaches out first trades closeness for pride.",
            nextNodeId: "t2-wait",
          },
          {
            id: "b",
            label:
              '"Hey. I hate feeling distant from you this morning. Can we talk through last night once we\'ve had coffee?"',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They exhale visibly: "Me too. Yeah, let\'s talk in a bit - last night felt rough."',
            insight: "Reaching out with warmth softens the tension before revisiting what happened.",
            nextNodeId: "t2-warm",
          },
          {
            id: "c",
            label: '"So are we just pretending last night didn\'t happen?"',
            quality: "reactive",
            points: 0,
            partnerReaction: 'They tense right back up: "I haven\'t even had coffee yet."',
            insight: "Sarcastic openers restart yesterday's heat immediately.",
            nextNodeId: "t2-wait",
          },
        ],
      },
      {
        id: "t2-wait",
        stepNumber: 2,
        context: "Mid-morning. You notice the knot in your stomach hasn't gone away.",
        speakerLine: 'They text from work: "Hope your day is going okay."',
        choices: [
          {
            id: "a",
            label:
              '"Yours too. Want to talk tonight when we\'re both relaxed? I\'d really like to hear your side of last night."',
            quality: "grounded",
            points: 100,
            partnerReaction: '"Yes, please. Thank you for saying that."',
            insight: "Showing curiosity about their side shifts the tone from tension to care.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"K."',
            quality: "reactive",
            points: 0,
            partnerReaction: "No reply for six hours. The distance grows heavier.",
            insight: "Cold one-letter replies keep the hurt dragging on.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: "Send a long text explaining your side so they don't misunderstand you.",
            quality: "mixed",
            points: 50,
            partnerReaction: '"Can we talk in person tonight? Long texts feel overwhelming at work."',
            insight: "Over-explaining over text rarely brings the warmth back.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t2-warm",
        stepNumber: 2,
        context: "You sit together for five minutes. They still look a little tender.",
        speakerLine: '"I felt pretty unheard when you brushed past what I was saying."',
        choices: [
          {
            id: "a",
            label:
              '"I hear you - I got defensive and missed what you were trying to say. Tell me how it felt on your end."',
            quality: "grounded",
            points: 100,
            partnerReaction: "They soften completely and share what mattered underneath.",
            insight: "Honest ownership plus curiosity turns yesterday's friction into deeper trust.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"I didn\'t brush past it, you were just interrupting me."',
            quality: "reactive",
            points: 0,
            partnerReaction: "The exact same argument restarts at 8:20 AM.",
            insight: "Re-arguing the play-by-play cancels the goodwill you just built.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"Sorry I\'m so bad at this."',
            quality: "mixed",
            points: 50,
            partnerReaction: "Now they feel pressured to comfort you instead of being heard.",
            insight: "Being harsh on yourself shifts the focus away from understanding each other.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t3",
        stepNumber: 3,
        context: "Once things have calmed down enough to talk openly, one question looks ahead.",
        speakerLine: '"How do we avoid getting stuck like that next time?"',
        choices: [
          {
            id: "a",
            label:
              '"Next time I feel myself shutting down, I\'ll say \'give me 20 minutes and I\'ll come back\' instead of going silent."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              '"I\'d love that. I can totally give you 20 minutes if I know you\'re coming back."',
            insight: "Agreeing on one simple habit ahead of time makes next time much easier.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"Just don\'t raise your voice and it won\'t happen."',
            quality: "reactive",
            points: 0,
            partnerReaction: "The conversation feels one-sided and fragile again.",
            insight: "Putting all the change on the other person skips your own part.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: '"Let\'s just try to be nicer."',
            quality: "mixed",
            points: 50,
            partnerReaction: "They nod, though neither of you has a clear plan for next time.",
            insight: "Good intentions fade under stress; a simple, specific plan sticks.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },

  {
    id: "stinging-joke",
    title: "The Stinging Joke",
    dimension: "direct_expression",
    dimensionLabel: "Directness",
    durationLabel: "3 turns · ~1 min",
    hook: "A casual teasing remark hurts more than they realized.",
    featured: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        context:
          "Walking home after dinner with friends. Earlier they joked about how much you over-plan trips, and everyone laughed.",
        speakerLine: '"That was such a fun night, right?"',
        choices: [
          {
            id: "a",
            label: '"Yeah." (go quiet for the rest of the walk and hope they notice)',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'Ten minutes later they look confused: "Wait, why are you suddenly so quiet?"',
            insight: "Hoping they'll guess what's wrong turns a small sting into a tense wall.",
            nextNodeId: "t2-quiet",
          },
          {
            id: "b",
            label:
              '"Mostly, yeah - though honestly, that over-planning joke at dinner stung a little."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They stop walking: "Oh - I didn\'t realize that landed hard. I\'m really sorry."',
            insight: "Simple, honest words without blame invite care instead of defensiveness.",
            nextNodeId: "t2-open",
          },
          {
            id: "c",
            label: '"You always make me the punchline in front of your friends."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'They bristle: "Always?! It was literally one lighthearted comment!"',
            insight: "Words like 'always' trigger immediate defense.",
            nextNodeId: "t2-quiet",
          },
        ],
      },
      {
        id: "t2-quiet",
        stepNumber: 2,
        context: "You're back inside. The tension is unmistakable.",
        speakerLine: '"Seriously, what\'s wrong? Talk to me."',
        choices: [
          {
            id: "a",
            label: '"Nothing, it\'s stupid. Forget it."',
            quality: "reactive",
            points: 0,
            partnerReaction: "They feel stuck and frustrated; you still feel hurt and unseen.",
            insight: "Brushing off your own feelings usually means they resurface later.",
            nextNodeId: "t3-retry",
          },
          {
            id: "b",
            label:
              '"Sorry for going quiet - honestly, that joke at dinner embarrassed me a bit."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They soften: "Thank you for telling me. I hate that I made you feel small."',
            insight: "Catching yourself shutting down and speaking up anyway is real growth.",
            nextNodeId: "t3-warm",
          },
          {
            id: "c",
            label: '"You should already know what you did."',
            quality: "reactive",
            points: 0,
            partnerReaction: "They throw their hands up and head into the other room.",
            insight: "Expecting them to read your mind turns hurt into a guessing game.",
            nextNodeId: "t3-retry",
          },
        ],
      },
      {
        id: "t2-open",
        stepNumber: 2,
        context: "They're listening warmly and clearly care.",
        speakerLine: '"I meant it affectionately, I swear - what would feel better next time?"',
        choices: [
          {
            id: "a",
            label:
              '"I know you didn\'t mean anything by it. Teasing me when it\'s just us is fine - I just feel self-conscious in front of a group."',
            quality: "grounded",
            points: 100,
            partnerReaction: '"Easy. Done. Thanks for just telling me straight."',
            insight: "Clear boundaries show the people who love you how to care for you well.",
            nextNodeId: "t3-warm",
          },
          {
            id: "b",
            label: '"It\'s fine, I\'m probably just being too sensitive."',
            quality: "mixed",
            points: 50,
            partnerReaction: "They shrug gently - your real boundary stays blurry.",
            insight: "Dismissing your own feelings undercuts an otherwise honest moment.",
            nextNodeId: "t3-warm",
          },
          {
            id: "c",
            label: '"Just don\'t talk about me at dinners."',
            quality: "mixed",
            points: 50,
            partnerReaction: "They feel like they have to walk on eggshells around friends.",
            insight: "Blanket rules create stiffness when a simple, specific request brings ease.",
            nextNodeId: "t3-warm",
          },
        ],
      },
      {
        id: "t3-warm",
        stepNumber: 3,
        context: "The moment settles. One last breath.",
        speakerLine: '"I\'m glad you told me instead of holding it in."',
        choices: [
          {
            id: "a",
            label: '"Me too - it felt way lighter saying it out loud."',
            quality: "grounded",
            points: 100,
            partnerReaction: "Warm hug. Trust just grew a little deeper.",
            insight: "Noticing the relief teaches your nervous system that honesty feels good.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"Yeah, well, next time think before joking."',
            quality: "reactive",
            points: 0,
            partnerReaction: "The warmth cools right back down.",
            insight: "A parting jab undoes the closeness you just created.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: '"Thanks for really listening - it means a lot."',
            quality: "grounded",
            points: 100,
            partnerReaction: "You both head inside smiling and relaxed.",
            insight: "Appreciating openness makes future honest talks even easier.",
            nextNodeId: null,
          },
        ],
      },
      {
        id: "t3-retry",
        stepNumber: 3,
        context: "Twenty minutes later, you're both getting ready for bed and the room still feels cold.",
        speakerLine: '"Hey - I really don\'t want to go to bed tense. Can you tell me what happened?"',
        choices: [
          {
            id: "a",
            label:
              '"Okay - I shut down earlier, sorry. The joke about my over-planning at dinner stung more than I expected."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They exhale with relief: "Oh - thank you for telling me. I\'m really sorry about that."',
            insight: "It's never too late to trade quiet withdrawal for one plain, honest sentence.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"I already said it\'s fine. Goodnight."',
            quality: "reactive",
            points: 0,
            partnerReaction: "You both turn off the lights feeling miles apart.",
            insight: "Staying closed off protects your pride for an hour, at the cost of closeness.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: '"I\'m too tired to get into it tonight, but I do want to tell you tomorrow."',
            quality: "mixed",
            points: 50,
            partnerReaction: '"Okay - I appreciate you saying that. Let\'s talk in the morning."',
            insight: "Naming that you need a moment - and promising to return - beats shutting down completely.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },

  {
    id: "slow-reply",
    title: "The Slow Reply",
    dimension: "autonomy",
    dimensionLabel: "Autonomy",
    durationLabel: "3 turns · ~1 min",
    hook: "Five hours of silence after a close evening stirs up worry.",
    featured: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        context:
          "3:40 PM. You texted at 10:30 AM after a great evening together. Still no reply. Your stomach drops.",
        speakerLine: "(Phone screen stays quiet. You've checked it six times.)",
        choices: [
          {
            id: "a",
            label:
              'Send a double-text: "Hey, did I say something weird last night? You seem quiet."',
            quality: "reactive",
            points: 0,
            partnerReaction:
              'An hour later: "Whoa, no! My phone was in my bag during back-to-back workshops."',
            insight: "Asking for instant reassurance leans on their inbox instead of steadying yourself.",
            nextNodeId: "t2-anxious",
          },
          {
            id: "b",
            label: "Put the phone in another room for an hour and go work out or make tea.",
            quality: "grounded",
            points: 100,
            partnerReaction:
              'When you return, a warm text is waiting: "Just escaped meetings! Thinking of you."',
            insight: "Stepping away from checking teaches your body that quiet space is safe.",
            nextNodeId: "t2-grounded",
          },
          {
            id: "c",
            label:
              "Assume they're pulling away and cancel your evening plans just in case they want to hang out.",
            quality: "reactive",
            points: 0,
            partnerReaction:
              "You sit around waiting and end up resenting both the silence and yourself.",
            insight: "Dropping your own plans to stay on standby feeds anxious urgency.",
            nextNodeId: "t2-anxious",
          },
        ],
      },
      {
        id: "t2-anxious",
        stepNumber: 2,
        context: "They finally reply warmly, then mention tonight's plans.",
        speakerLine:
          '"Hey! Wild workday. Honestly I\'m drained and want a solo night to recharge - good for tomorrow?"',
        choices: [
          {
            id: "a",
            label: '"Are you sure nothing is wrong between us?"',
            quality: "mixed",
            points: 50,
            partnerReaction:
              'They sigh gently: "Truly nothing - I just need a quiet night to read."',
            insight: "Treating their need for rest as a bad sign adds quiet pressure.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"Totally - enjoy the rest! I\'ll have a cozy night in and see you tomorrow."',
            quality: "grounded",
            points: 100,
            partnerReaction: '"You\'re the best. Can\'t wait for tomorrow."',
            insight: "Welcoming their space without taking it personally builds real security.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"Fine, whatever you need."',
            quality: "reactive",
            points: 0,
            partnerReaction: "They now feel guilty for taking a healthy evening alone.",
            insight: "A cold reply makes healthy space feel like a mistake.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t2-grounded",
        stepNumber: 2,
        context: "You feel steadier. They mention wanting a quiet solo evening tonight.",
        speakerLine: '"Crazy day - thinking of taking a solo night to reset. Tomorrow still on?"',
        choices: [
          {
            id: "a",
            label: '"Sounds great - I\'ll enjoy a quiet night too. Looking forward to tomorrow."',
            quality: "grounded",
            points: 100,
            partnerReaction: '"Love that. Sleep well tonight!"',
            insight: "Enjoying your own company turns space from worry into rest.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"Sure - I\'ll wait up just in case you change your mind."',
            quality: "mixed",
            points: 50,
            partnerReaction: "You stay on standby instead of actually enjoying your own night.",
            insight: "Hovering on standby keeps your mood tied to their plans.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: '"Oh okay... I thought we were getting close after last night."',
            quality: "reactive",
            points: 0,
            partnerReaction: "Closeness starts to feel heavy instead of easy.",
            insight: "Needing a solo evening doesn't erase closeness.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t3",
        stepNumber: 3,
        context: "You have the evening to yourself. What helps you feel grounded?",
        speakerLine: "(7:00 PM. Quiet apartment. No obligations.)",
        choices: [
          {
            id: "a",
            label:
              "Cook something good, put your phone on Do Not Disturb, and enjoy a hobby you love.",
            quality: "grounded",
            points: 100,
            partnerReaction:
              "You wake up rested, centered, and genuinely excited to see them tomorrow.",
            insight: "Enjoying your own company makes connection a joyful choice instead of a craving.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: "Scroll social media checking when they were last active.",
            quality: "reactive",
            points: 0,
            partnerReaction: "Anxiety spikes out of nowhere even though everything is fine.",
            insight: "Checking for clues creates worry where none exists.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: "Text a close friend to catch up over a walk.",
            quality: "grounded",
            points: 100,
            partnerReaction:
              "Spending time with friends keeps your whole mood from riding on one person.",
            insight: "A full, grounded life makes close relationships even stronger.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },

  {
    id: "voices-rising",
    title: "Voices Rising at 10 PM",
    dimension: "deescalation",
    dimensionLabel: "De-escalation",
    durationLabel: "3 turns · ~1 min",
    hook: "A late-night disagreement about holiday plans starts heating up fast.",
    featured: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        context:
          "10:15 PM. You're both tired. A talk about visiting family suddenly gets loud and fast.",
        speakerLine: '"You NEVER listen when I bring up my family\'s schedule!"',
        choices: [
          {
            id: "a",
            label: '"Don\'t yell at me - you\'re the one being impossible right now!"',
            quality: "reactive",
            points: 0,
            partnerReaction:
              "Volume doubles. Both of you say sharp things you'll regret by morning.",
            insight: "Matching their volume pours fuel right onto an exhausted moment.",
            nextNodeId: "t2-hot",
          },
          {
            id: "b",
            label: "Walk out silently and slam the bedroom door.",
            quality: "reactive",
            points: 0,
            partnerReaction: "They feel left mid-sentence and the distance widens overnight.",
            insight: "Walking out without saying when you'll return feels like punishment, not a pause.",
            nextNodeId: "t2-hot",
          },
          {
            id: "c",
            label:
              '"Hey - we\'re both tired and getting heated. Can we pause for tonight and talk fresh over coffee tomorrow morning?"',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They pause, catching their breath: "...Okay. You\'re right. Morning is better."',
            insight: "Calling a clear pause protects both of you before sharp words land.",
            nextNodeId: "t2-cool",
          },
        ],
      },
      {
        id: "t2-hot",
        stepNumber: 2,
        context: "Your heart is pounding. You feel the urge to fire off one last sharp line.",
        speakerLine: '"Unbelievable. Every single time we try to plan something!"',
        choices: [
          {
            id: "a",
            label:
              'Take a breath and lower your voice: "I\'m too worked up to talk well right now. Give me 15 minutes to cool off and I\'ll come right back."',
            quality: "grounded",
            points: 100,
            partnerReaction: "The sharp energy breaks right away. They nod quietly.",
            insight: "Slowing things down mid-argument still prevents morning-after regret.",
            nextNodeId: "t3-smooth",
          },
          {
            id: "b",
            label: "Bring up an unrelated mistake they made two months ago.",
            quality: "reactive",
            points: 0,
            partnerReaction: "The disagreement spirals into a two-hour argument about everything.",
            insight: "Bringing up old grievances turns one small issue into an exhausting fight.",
            nextNodeId: "t3-reset",
          },
          {
            id: "c",
            label: '"Fine, do whatever you want, I don\'t even care."',
            quality: "mixed",
            points: 50,
            partnerReaction: "They hear shut-down frustration instead of real agreement.",
            insight: "Giving up sarcastically leaves the real issue simmering.",
            nextNodeId: "t3-reset",
          },
        ],
      },
      {
        id: "t2-cool",
        stepNumber: 2,
        context: "Next morning, 9:05 AM. Rested, fed, and calm.",
        speakerLine: '"Thanks for pausing last night. I was way too tired."',
        choices: [
          {
            id: "a",
            label:
              '"Same - glad we waited. Walk me through what matters most to you about your family\'s dates."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              "In ten calm minutes, you work out a split schedule you both genuinely like.",
            insight: "Waiting until you're rested and calm makes most tough talks effortless.",
            nextNodeId: "t3-smooth",
          },
          {
            id: "b",
            label: '"Yeah, you really lost your temper there."',
            quality: "reactive",
            points: 0,
            partnerReaction: "Morning calm evaporates right back into defensiveness.",
            insight: "Policing last night's tone wastes a fresh start.",
            nextNodeId: "t3-reset",
          },
          {
            id: "c",
            label: '"Let\'s just skip talking about holidays for now."',
            quality: "mixed",
            points: 50,
            partnerReaction: "Putting it off delays the stress until the week before the trip.",
            insight: "Coming back to the topic builds trust that pauses actually work.",
            nextNodeId: "t3-reset",
          },
        ],
      },
      {
        id: "t3-smooth",
        stepNumber: 3,
        context: "Wrapping up the conversation on a calm note.",
        speakerLine: '"That went way smoother than when we were heated."',
        choices: [
          {
            id: "a",
            label: '"Let\'s make a deal - no heavy planning talks after 9:30 PM."',
            quality: "grounded",
            points: 100,
            partnerReaction: '"Agreed - best rule we\'ve made all year."',
            insight: "A simple habit you both agree on beats relying on willpower when exhausted.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"Yeah, just remember that next time."',
            quality: "mixed",
            points: 50,
            partnerReaction: "Lands a little lecturing, though the plan still holds.",
            insight: "Shared 'we' agreements land much warmer than 'you remember' reminders.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: '"Glad we sorted it - ready for a good day together."',
            quality: "grounded",
            points: 100,
            partnerReaction: "Warmth and ease are completely back.",
            insight: "Closing warmly reinforces that you can handle disagreements well.",
            nextNodeId: null,
          },
        ],
      },
      {
        id: "t3-reset",
        stepNumber: 3,
        context: "Later that day, the dust has settled and the tension still lingers.",
        speakerLine: '"I hate when planning talks get so tense between us."',
        choices: [
          {
            id: "a",
            label:
              '"Me too. Next time things get heated late at night, let\'s pause right away and pick it up rested."',
            quality: "grounded",
            points: 100,
            partnerReaction: '"Deal. I don\'t want to fight like that either."',
            insight: "Even after a rough moment, agreeing on a calmer pause habit resets trust.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: '"Well, we wouldn\'t if you didn\'t start yelling."',
            quality: "reactive",
            points: 0,
            partnerReaction: "The exact same loop starts back up.",
            insight: "Pointing fingers keeps the frustration alive.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: '"Yeah, let\'s just move on."',
            quality: "mixed",
            points: 50,
            partnerReaction: "Tension fades a bit, though the holiday plans are still unresolved.",
            insight: "Moving on feels easier in the moment, but a quick reset prevents a repeat.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },

  {
    id: "snappy-evening",
    title: "The Snappy Evening",
    dimension: "ownership",
    dimensionLabel: "Ownership",
    durationLabel: "3 turns · ~1 min",
    hook: "You're already stressed from work and snap at your partner over a simple question.",
    featured: true,
    nodes: [
      {
        id: "t1",
        stepNumber: 1,
        context:
          '6:10 PM. Your inbox blew up all afternoon. Your partner asks cheerfully what you want for dinner, and you snap: "Can you just decide for once?!"',
        speakerLine: 'They blink, hurt: "Whoa - what was that for?"',
        choices: [
          {
            id: "a",
            label:
              '"I\'ve been making decisions all day and you always ask me the second I walk in!"',
            quality: "reactive",
            points: 0,
            partnerReaction: 'They pull back: "I was just trying to cook for us."',
            insight: "Blaming them for your rough day turns your stress into their fault.",
            nextNodeId: "t2-def",
          },
          {
            id: "b",
            label:
              '"Wait - I\'m sorry. That wasn\'t about you. My workday fried me and I snapped."',
            quality: "grounded",
            points: 100,
            partnerReaction:
              'They soften instantly: "Oof, rough afternoon? Come sit down - I\'ll pick dinner."',
            insight: "Fast, excuse-free ownership stops stress from turning into an argument.",
            nextNodeId: "t2-own",
          },
          {
            id: "c",
            label: '"Sorry, I\'m just stressed - but you could have checked the fridge first."',
            quality: "mixed",
            points: 50,
            partnerReaction: 'The "but" erases the apology; they stay guarded.',
            insight: "Any apology followed by 'but' sounds like an excuse.",
            nextNodeId: "t2-def",
          },
        ],
      },
      {
        id: "t2-def",
        stepNumber: 2,
        context: "Ten minutes later, you notice the guilt sitting in your chest.",
        speakerLine: "(They're quietly chopping vegetables on their own.)",
        choices: [
          {
            id: "a",
            label:
              'Walk over: "Hey - I owe you a real apology. I took my work stress out on you and I\'m really sorry."',
            quality: "grounded",
            points: 100,
            partnerReaction: 'They hug you back: "Thank you for saying that - I appreciate it."',
            insight: "A sincere second-chance apology still repairs trust completely.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: "Act overly cheerful and hope it blows over.",
            quality: "mixed",
            points: 50,
            partnerReaction: "They play along, but the unacknowledged sting lingers.",
            insight: "Skipping a real apology leaves quiet distance behind.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label: "Stay in the other room brooding about how bad your evening is.",
            quality: "reactive",
            points: 0,
            partnerReaction: "A 10-second snap turns into a ruined night.",
            insight: "Letting guilt keep you hiding makes a small miss much heavier.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t2-own",
        stepNumber: 2,
        context: "You sit for a moment and feel your shoulders actually drop.",
        speakerLine: '"Want to vent about work, or just decompress in quiet for a bit?"',
        choices: [
          {
            id: "a",
            label: '"Ten minutes of quiet to shake off the day, then I\'d love to hang out."',
            quality: "grounded",
            points: 100,
            partnerReaction: '"Deal. Take ten."',
            insight: "Saying what you need plainly keeps small stress from building up.",
            nextNodeId: "t3",
          },
          {
            id: "b",
            label: '"I\'m fine, let\'s just eat." (still carrying tension)',
            quality: "mixed",
            points: 50,
            partnerReaction: "You stay slightly brisk through dinner.",
            insight: "Taking a short breather stops leftover irritability from leaking out.",
            nextNodeId: "t3",
          },
          {
            id: "c",
            label:
              '"Honestly I feel overwhelmed and embarrassed for snapping - thanks for being kind."',
            quality: "grounded",
            points: 100,
            partnerReaction: '"Always. Glad you caught it."',
            insight: "Being honest about how you feel without blaming anyone deepens closeness.",
            nextNodeId: "t3",
          },
        ],
      },
      {
        id: "t3",
        stepNumber: 3,
        context: "How do you handle the next rough evening differently?",
        speakerLine: "(Next workday ends just as hectically.)",
        choices: [
          {
            id: "a",
            label:
              'Walk in and say upfront: "Rough day - my patience is low, give me 15 minutes to reset."',
            quality: "grounded",
            points: 100,
            partnerReaction: "Zero snaps, zero hurt feelings, immediate warmth.",
            insight: "Giving a quick heads-up when you're drained protects the people around you.",
            nextNodeId: null,
          },
          {
            id: "b",
            label: "Power through and hope nobody asks you anything.",
            quality: "mixed",
            points: 50,
            partnerReaction: "High chance of snapping again the moment something small comes up.",
            insight: "Unspoken limits almost always leak out as sharpness.",
            nextNodeId: null,
          },
          {
            id: "c",
            label: "Take a 5-minute walk around the block before coming inside.",
            quality: "grounded",
            points: 100,
            partnerReaction: "You step through the door calm and present.",
            insight: "Taking five minutes to unwind before walking in leaves work stress at the door.",
            nextNodeId: null,
          },
        ],
      },
    ],
  },
];

export const MORE_SCENARIOS: ScenarioChain[] = [
  ...EXTRA_SCENARIOS_A,
  ...EXTRA_SCENARIOS_B,
];

export const PRACTICE_SCENARIOS: ScenarioChain[] = [
  ...FEATURED_SCENARIOS,
  ...MORE_SCENARIOS,
];
