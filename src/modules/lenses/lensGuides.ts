import type { FrameworkIconKey } from "@/modules/assessment/frameworks";

export interface LensGuide {
  id: FrameworkIconKey;
  origin: string;
  oneLiner: string;
  philosophy: {
    bigIdea: string;
    pillars: { title: string; line: string }[];
  };
  science: {
    whyItWorks: string;
    keyFindings: string[];
  };
  practice: {
    spotIt: string;
    microRep: string;
    phrase: string;
  };
  forYou: {
    strong: string;
    moderate: string;
    growth: string;
  };
}

export const LENS_GUIDES: Record<FrameworkIconKey, LensGuide> = {
  gottman: {
    id: "gottman",
    origin: "Drs. John & Julie Gottman · 1970s–present",
    oneLiner: "Healthy closeness isn't about never disagreeing - it's about how gently you repair.",
    philosophy: {
      bigIdea:
        "Even the happiest couples have recurring friction. What keeps trust warm is noticing small moments of connection ('bids') and catching defensiveness before it hardens into distance.",
      pillars: [
        { title: "Soft Start-Up", line: "Open hard topics gently, focusing on how you feel instead of attacking character." },
        { title: "Repair Bids", line: "Small words or humor that lower tension mid-argument ('Wait, I'm on your team')." },
        { title: "Turning Toward", line: "Meeting everyday bids for attention with curiosity instead of brushing past." },
      ],
    },
    science: {
      whyItWorks:
        "Across 40+ years of 'Love Lab' observations, the Gottmans found that physiological flooding (heart rate >100 bpm) makes constructive listening nearly impossible until you pause.",
      keyFindings: [
        "Stable relationships maintain roughly a 5:1 ratio of warm interactions to tense ones during conflict.",
        "Repair attempts matter far more than never getting triggered in the first place.",
      ],
    },
    practice: {
      spotIt: "You feel an urge to explain why you're right before the other person finishes their sentence.",
      microRep: "Look for the 10% of truth in what they just said and validate that piece first.",
      phrase: "Wait - let me slow down. I hear how frustrating that felt, and I want to understand your side.",
    },
    forYou: {
      strong: "Your recent check-ins show steady repair instincts and low defensiveness - keep protecting that warmth.",
      moderate: "You already care deeply about repair; softening the first 30 seconds of a tough talk will make it feel even lighter.",
      growth: "Right now, defensiveness or pulling back can jump in fast under stress. One early repair phrase changes the whole room.",
    },
  },
  attachment: {
    id: "attachment",
    origin: "John Bowlby & Mary Ainsworth · 1950s–present",
    oneLiner: "How safe your nervous system feels when people come close - or take a breath of space.",
    philosophy: {
      bigIdea:
        "Attachment styles aren't life sentences - they're adaptive safety strategies you learned early on. 'Earned security' happens as you teach your nervous system that closeness and autonomy can coexist.",
      pillars: [
        { title: "Secure Base", line: "Feeling steady both when connected and when spending time apart." },
        { title: "Anxious Pull", line: "Quiet replies or space trigger an alarm that whispers 'am I losing them?'" },
        { title: "Avoidant Shield", line: "Emotional intensity triggers an urge to pull back to feel safe and in control." },
      ],
    },
    science: {
      whyItWorks:
        "Humans are biologically wired for co-regulation. When attachment alarms fire, the brain treats relational distance like physical danger - until consistent, plain communication rewires that threat map.",
      keyFindings: [
        "Neuroimaging shows holding a trusted partner's hand measurably lowers threat-center activation.",
        "Roughly 25-30% of adults shift toward 'earned security' through self-awareness and steady relationships.",
      ],
    },
    practice: {
      spotIt: "A slow text reply pulls your focus away from your day, or a tender conversation makes you want to shut down.",
      microRep: "Name the attachment alarm kindly ('My closeness radar is loud right now') and stay anchored in one grounding activity for 15 minutes.",
      phrase: "I noticed a little wave of worry when things got quiet - no rush, just checking in warmly.",
    },
    forYou: {
      strong: "You hold a steady inner base - both closeness and solo space feel welcoming rather than threatening.",
      moderate: "You're mostly grounded, with occasional sensitivity when replies slow down or space feels sudden.",
      growth: "Distance or unanswered cues can stir real tension right now. Gentle solo routines and plain check-ins build earned safety fast.",
    },
  },
  bowen: {
    id: "bowen",
    origin: "Dr. Murray Bowen · 1950s–1970s",
    oneLiner: "Staying warmly connected to someone without absorbing their stress as your own.",
    philosophy: {
      bigIdea:
        "Bowen called emotional maturity 'self-differentiation' - being able to stay close to someone who is upset without either fusing into their panic or cutting off coldly to protect yourself.",
      pillars: [
        { title: "Calm Presence", line: "Being near someone's storm without catching the storm yourself." },
        { title: "Clear Edges", line: "Knowing where your feelings end and another person's begin." },
        { title: "Connected Autonomy", line: "Holding your own values and hobbies while staying deeply loving." },
      ],
    },
    science: {
      whyItWorks:
        "Emotional contagion happens automatically through mirror neurons and tone of voice. Differentiated pauses engage your prefrontal cortex so empathy stays warm without turning into overwhelm.",
      keyFindings: [
        "Higher self-differentiation predicts lower chronic anxiety and higher relationship satisfaction.",
        "One calm person in an anxious room often lowers the entire room's nervous-system arousal.",
      ],
    },
    practice: {
      spotIt: "Someone you love has a hard evening, and within minutes your own mood feels heavy or responsible for fixing it.",
      microRep: "Drop your shoulders, feel your feet on the floor, and silently remind yourself: 'I can care deeply without carrying this for them.'",
      phrase: "I'm right here with you while you sort through tonight - you don't have to rush.",
    },
    forYou: {
      strong: "You balance warmth and personal grounding well, staying present without losing your own center.",
      moderate: "You hold your center most days; noticing when you start absorbing someone else's stress will free up a lot of energy.",
      growth: "Other people's moods can easily pull your peace off balance right now. Practicing tiny pauses before absorbing or fixing builds real steadiness.",
    },
  },
  nvc: {
    id: "nvc",
    origin: "Dr. Marshall Rosenberg · 1960s–2000s",
    oneLiner: "Saying what you feel and what you need plainly - without blame or hoping people guess.",
    philosophy: {
      bigIdea:
        "Behind every sharp critique or silent withdrawal is an unmet human need (for rest, reassurance, respect, or clarity). Naming that need cleanly turns conflict into collaboration.",
      pillars: [
        { title: "Observation", line: "State what happened simply, like a camera saw it - without labels." },
        { title: "Feeling & Need", line: "Name the honest feeling and what you're longing for underneath." },
        { title: "Clear Request", line: "Ask for one concrete, doable next step instead of a vague wish." },
      ],
    },
    science: {
      whyItWorks:
        "Blaming language triggers defensive threat circuits in listeners within milliseconds. Concrete, non-accusatory requests keep the listener's empathy network open and engaged.",
      keyFindings: [
        "Naming specific feelings ('stung', 'stretched thin') reduces emotional intensity faster than broad labels.",
        "Specific positive requests ('Could we talk at 7?') succeed far more often than negative complaints.",
      ],
    },
    practice: {
      spotIt: "You go quiet after something stings, hoping the other person will notice and bring it up.",
      microRep: "Draft a 2-sentence plain request: 'When [moment], I felt [feeling]. Would you be open to [small ask]?'",
      phrase: "When plans changed last minute, I felt a bit unanchored. Could we give each other a quick heads-up next time?",
    },
    forYou: {
      strong: "You speak plainly and kindly - people around you don't have to guess where they stand.",
      moderate: "You're clear on everyday topics; adding one small, concrete request on tender subjects will bring even more relief.",
      growth: "Important needs can stay unspoken right now. Practicing one small, plain sentence at a time makes honesty feel much safer.",
    },
  },
  dbt: {
    id: "dbt",
    origin: "Dr. Marsha Linehan · 1980s–present",
    oneLiner: "Practical pause skills for riding out intense heat without saying things you regret.",
    philosophy: {
      bigIdea:
        "'Dialectical' means holding two truths at once: you can completely accept how intensely you feel right now AND still choose a steadier response than your first impulse.",
      pillars: [
        { title: "Wise Mind", line: "The calm overlap between raw emotion and clear logic." },
        { title: "STOP Pause", line: "Stop, Take a breath, Observe your body, Proceed mindfully." },
        { title: "Distress Tolerance", line: "Surviving an emotional spike without making the moment heavier." },
      ],
    },
    science: {
      whyItWorks:
        "DBT pairs cognitive skills with body-first regulation (paced exhale, cool water, muscle release) to quickly stimulate the vagus nerve and lower acute adrenaline spikes.",
      keyFindings: [
        "An un-fueled physiological emotion wave naturally crests and begins subsiding within ~90 seconds.",
        "Time-boxed pauses (15-20 min) prevent impulsive remarks while preserving trust that you'll return.",
      ],
    },
    practice: {
      spotIt: "Your voice rises, your jaw tightens, or you feel an urgent rush to fire back a text immediately.",
      microRep: "Exhale slower than you inhale (4s in, 6s out) for three rounds before replying - or call a warm 15-minute pause.",
      phrase: "I care about this and I'm feeling too heated to speak well. Give me 20 minutes to cool down and I'll come right back.",
    },
    forYou: {
      strong: "You catch rising heat early and know how to slow the room down before sharp words land.",
      moderate: "Your pause reflex is taking root - having one go-to pause phrase ready will help on tougher days.",
      growth: "Emotions can move fast right now. Practicing a 60-second Pause & Ground before reacting is the single highest-leverage rep you can build.",
    },
  },
  act: {
    id: "act",
    origin: "Dr. Steven Hayes · 1980s–present",
    oneLiner: "Letting uncomfortable feelings ride along in the passenger seat without handing them the wheel.",
    philosophy: {
      bigIdea:
        "Trying to force anxiety or hurt to disappear often makes it louder. Psychological flexibility means making gentle room for discomfort while taking small actions aligned with who you want to be.",
      pillars: [
        { title: "Unhooking", line: "Noticing 'I'm having the thought that...' instead of treating every thought as fact." },
        { title: "Willingness", line: "Allowing a tough feeling to pass through without rushing to escape or numb it." },
        { title: "Values First", line: "Letting kindness, honesty, or calm steer your next step even when uneasy." },
      ],
    },
    science: {
      whyItWorks:
        "Over 1,000 randomized trials show that fighting unwanted feelings ('experiential avoidance') fuels anxiety loops, whereas mindful acceptance lowers distress and boosts follow-through.",
      keyFindings: [
        "Adding 'I notice I'm having the thought that...' creates measurable distance from anxious rumination.",
        "Values-guided micro-actions build self-trust much faster than waiting to 'feel 100% ready'.",
      ],
    },
    practice: {
      spotIt: "You avoid a needed conversation or give up a boundary just to get rid of short-term awkwardness.",
      microRep: "Ask softly: 'Can I let this 20 seconds of discomfort sit next to me while I do the honest thing anyway?'",
      phrase: "I feel a little nervous bringing this up, and I still want to share it honestly with you.",
    },
    forYou: {
      strong: "You're able to sit with tender feelings and still act from your values rather than reflex.",
      moderate: "You're growing comfortable letting uneasy feelings pass through without rushing to escape them.",
      growth: "Discomfort can feel urgent to fix or avoid right now. Tiny reps of pausing with a feeling for 30 seconds build quiet confidence.",
    },
  },
  eft: {
    id: "eft",
    origin: "Dr. Sue Johnson · 1980s–present",
    oneLiner: "Spotting the dance of 'pushing vs. pulling away' and reaching back out safely.",
    philosophy: {
      bigIdea:
        "Beneath most surface arguments (chores, tone, timing) is a much softer question: 'Are you there for me? Do I matter to you?' Seeing the recurring cycle as the opponent - not each other - changes everything.",
      pillars: [
        { title: "Name the Cycle", line: "See the pursue/withdraw loop as a shared habit rather than a character flaw." },
        { title: "Softer Emotion", line: "Look under anger or silence to find the hurt, fear, or longing beneath." },
        { title: "Safe Reach", line: "Send one small, warm signal that invites reconnection without blame." },
      ],
    },
    science: {
      whyItWorks:
        "EFT is one of the highest-efficacy relationship approaches ever studied, showing lasting neural changes in how partners soothe threat responses when emotional accessibility improves.",
      keyFindings: [
        "70-75% of couples in EFT studies move from chronic distress into lasting reconnection.",
        "Sharing the softer feeling beneath anger ('I felt lonely') immediately lowers a partner's threat guard.",
      ],
    },
    practice: {
      spotIt: "After friction, silence stretches out and you catch yourself waiting for the other person to blink first.",
      microRep: "Break the cold spell with one warm sentence about missing closeness - even before every detail is solved.",
      phrase: "I hate feeling distant from you. Even if we still sort that out later, I want to be close again.",
    },
    forYou: {
      strong: "You stay emotionally reachable and restore warmth naturally after rough patches.",
      moderate: "You come back after a cool-off; naming the softer feeling underneath makes reconnecting even gentler.",
      growth: "Pulling back or waiting out distance feels safer right now. One tiny warm bid after conflict breaks the ice faster than you'd expect.",
    },
  },
  cbt: {
    id: "cbt",
    origin: "Dr. Aaron Beck · 1960s–present",
    oneLiner: "Gently fact-checking automatic stories before treating them as the whole truth.",
    philosophy: {
      bigIdea:
        "When we're tired or stressed, our brain fills in blanks with protective shortcuts - like mind-reading ('they're annoyed with me') or assuming neutral remarks are hidden criticism. Checking the story brings instant calm.",
      pillars: [
        { title: "Spot the Story", line: "Notice the split-second interpretation your mind added to a neutral fact." },
        { title: "Check Gently", line: "Ask 'What's another kind, ordinary explanation for this?'" },
        { title: "Ask Directly", line: "Replace silent guessing with one calm, curious question." },
      ],
    },
    science: {
      whyItWorks:
        "Cognitive reappraisal activates the ventromedial prefrontal cortex, which directly quiets amygdala alarm signals - shifting both emotional intensity and physical tension.",
      keyFindings: [
        "Under stress, humans show a measurable 'negativity bias' that interprets ambiguous facial expressions as critical.",
        "Simply writing or naming an alternative explanation lowers perceived threat within minutes.",
      ],
    },
    practice: {
      spotIt: "A short text or neutral comment about chores instantly feels like hidden disappointment or critique.",
      microRep: "Before replying, invent one completely boring, non-personal explanation (e.g. 'They're just tired or busy') and verify with curiosity.",
      phrase: "My brain just read that as criticism - let me check, were you just flagging logistics, or is something on your mind?",
    },
    forYou: {
      strong: "You pause to reality-check assumptions instead of reacting to worst-case stories.",
      moderate: "You catch most mind-reading habits; checking neutral remarks with curiosity will keep small moments light.",
      growth: "Neutral comments can easily sound sharp right now. Asking one clarifying question before defending protects your peace.",
    },
  },
  polyvagal: {
    id: "polyvagal",
    origin: "Dr. Stephen Porges · 1990s–present",
    oneLiner: "Listening to your body's three safety gears: Open, Revved Up, or Shut Down.",
    philosophy: {
      bigIdea:
        "Your reactions aren't moral failures - they're autonomic nervous-system states trying to keep you safe. You can't talk a revved-up body into calm with logic alone; you soothe the body first, and clarity follows.",
      pillars: [
        { title: "Safe & Open", line: "Ventral Vagal - steady breath, soft voice, curiosity, and connection." },
        { title: "Fight / Flight", line: "Sympathetic - tight chest, fast words, urge to fix, argue, or run." },
        { title: "Freeze / Numb", line: "Dorsal Vagal - heavy fog, going silent, shutting down to ride out overwhelm." },
      ],
    },
    science: {
      whyItWorks:
        "Roughly 80% of vagus nerve fibers run *upward* from body to brain. Changing your breath rhythm, posture, or gaze sends a direct physical 'you are safe now' signal back to your mind.",
      keyFindings: [
        "Longer exhales activate parasympathetic 'vagal brake' pathways, slowing heart rate within 3-4 breaths.",
        "Warm tone of voice and soft eye contact are biological cues of safety ('neuroception').",
      ],
    },
    practice: {
      spotIt: "Your shoulders creep up, your chest tightens, or your mind suddenly goes blank mid-conversation.",
      microRep: "Do two physiological sighs (double inhale through the nose, long slow exhale through the mouth) and soften your gaze.",
      phrase: "My body just jumped into high gear - give me one minute to catch my breath so I can really hear you.",
    },
    forYou: {
      strong: "Your nervous system stays anchored in safety well, helping you stay open and steady under pressure.",
      moderate: "You move between groundedness and occasional stress spikes; noticing your earliest body cue helps you reset quickly.",
      growth: "Your stress gear can flip on fast right now. Body-first tools like Pause & Ground (60s) will unlock clarity much faster than overthinking.",
    },
  },
  karpman: {
    id: "karpman",
    origin: "Dr. Stephen Karpman · 1968",
    oneLiner: "Stepping out of blaming, rescuing, or feeling helpless into calm personal ownership.",
    philosophy: {
      bigIdea:
        "Under stress, people unconsciously slip into three exhausting roles: Blamer, Over-Fixer, or Helpless Victim. Stepping off the triangle means owning your part clearly while letting other adults own theirs.",
      pillars: [
        { title: "Creator", line: "Instead of feeling powerless, ask 'What small choice is in my hands right now?'" },
        { title: "Coach", line: "Instead of over-fixing, support others while trusting them to handle their own feelings." },
        { title: "Challenger", line: "Instead of blaming, name boundaries plainly with kindness and honesty." },
      ],
    },
    science: {
      whyItWorks:
        "Perceived agency ('internal locus of control') dramatically reduces cortisol and resentment. Clear ownership stops the ping-pong of blame and guilt that keeps conflict looping.",
      keyFindings: [
        "People who focus on their own 10% of agency recover from interpersonal friction significantly faster.",
        "Over-rescuing often breeds quiet resentment because it trades honest boundaries for short-term peace.",
      ],
    },
    practice: {
      spotIt: "You catch yourself thinking 'they made me feel this way' - or rushing to fix someone else's mood at your own expense.",
      microRep: "Ask gently: 'What part of this is mine to own, and what part belongs to them?'",
      phrase: "I'm noticing my own irritability tonight - that's mine to settle, not yours to fix.",
    },
    forYou: {
      strong: "You stay grounded in personal agency - owning your feelings cleanly without over-fixing or blaming.",
      moderate: "You hold solid accountability most of the time, with occasional pulls into fixing or stepping back.",
      growth: "Stress can nudge you toward over-fixing or outer blame right now. Returning to one small choice in your control brings instant relief.",
    },
  },
  mbt: {
    id: "mbt",
    origin: "Drs. Peter Fonagy & Anthony Bateman · 1990s–present",
    oneLiner: "Holding your own feelings AND the other person's inner world at the same time.",
    philosophy: {
      bigIdea:
        "Mentalization is simple curiosity: remembering that other people have hidden fears, stress, and blind spots just like you do - and that we can never know their intent with 100% certainty without asking.",
      pillars: [
        { title: "Not-Knowing Stance", line: "Hold your read of someone's motive lightly ('I could be misreading this')." },
        { title: "Dual Awareness", line: "Keep both 'what I feel' and 'what they might be feeling' in view." },
        { title: "Curious Check", line: "Ask 'How did that land on your end?' before locking in a story." },
      ],
    },
    science: {
      whyItWorks:
        "High emotional arousal temporarily turns down the brain's perspective-taking network ('mentalizing switch'). Pausing to get curious turns that network back on and immediately lowers defensiveness.",
      keyFindings: [
        "Reflective curiosity ('help me see what you saw') reduces relational escalation across clinical studies.",
        "You cannot simultaneously stay intensely curious and intensely defensive - curiosity crowds out heat.",
      ],
    },
    practice: {
      spotIt: "You feel 100% certain you know *why* someone did something hurtful, and it sounds unkind.",
      microRep: "Pause and ask: 'If they weren't trying to hurt me, what stress or fear might have been behind that moment?'",
      phrase: "I want to make sure I'm not filling in the blanks - how did that moment feel on your side?",
    },
    forYou: {
      strong: "You hold both your own truth and other people's perspectives clearly, even when emotions run high.",
      moderate: "You're naturally empathetic when calm, with curiosity dipping slightly during heated moments.",
      growth: "When upset, tunnel vision can take over fast. One curious check-in question brings both sides back into view.",
    },
  },
  self_compassion: {
    id: "self_compassion",
    origin: "Dr. Kristin Neff · 2003–present",
    oneLiner: "Meeting your own mistakes with kindness so sincere accountability feels safe, not crushing.",
    philosophy: {
      bigIdea:
        "Harsh self-criticism doesn't make us more mature - it triggers shame, which makes us defensive and terrified to say 'I'm sorry.' Self-compassion makes owning mistakes feel light, honest, and human.",
      pillars: [
        { title: "Self-Kindness", line: "Speak to yourself the way you'd comfort a close friend who slipped up." },
        { title: "Common Humanity", line: "Remember that imperfect moments are part of being human, not proof you're broken." },
        { title: "Clean Repair", line: "Because your worth isn't on trial, saying 'I got that wrong' becomes simple." },
      ],
    },
    science: {
      whyItWorks:
        "Self-criticism triggers the threat-defense system (cortisol & adrenaline). Self-compassion activates the mammalian caregiving system (oxytocin & calm), which directly boosts willingness to repair.",
      keyFindings: [
        "Research shows self-compassionate people take *more* personal responsibility for mistakes, not less.",
        "Lower shame predicts faster, more sincere apologies without 'but...' disclaimers.",
      ],
    },
    practice: {
      spotIt: "After snapping or making a mistake, a harsh inner voice piles on shame - making it harder to reach out and apologize.",
      microRep: "Place a hand on your chest, exhale, and say: 'I messed up that moment, and I'm still a good person learning.' Then offer a clean apology.",
      phrase: "I see how sharply that landed earlier. I'm really sorry - no excuses, I want to handle that gentler next time.",
    },
    forYou: {
      strong: "You pair warmth with clean ownership - mistakes don't derail your self-worth or your apologies.",
      moderate: "You take responsibility well, though a bit of inner tension can still linger after a slip-up.",
      growth: "Harsh self-judgment can make apologies feel heavy right now. Being gentler with yourself actually makes owning mistakes much easier.",
    },
  },
  ta: {
    id: "ta",
    origin: "Dr. Eric Berne · 1950s–1960s",
    oneLiner: "Speaking from your calm, grounded Adult voice instead of old reactive habits.",
    philosophy: {
      bigIdea:
        "Transactional Analysis notices three everyday communication voices inside all of us: the critical/controlling habit ('Parent'), the hurt/rebellious reflex ('Child'), and the calm, present 'Adult' who responds to what's actually happening now.",
      pillars: [
        { title: "Present Adult", line: "Calm, respectful, problem-solving tone anchored in right now." },
        { title: "Old Scripts", line: "Spotting when a tone feels borrowed from childhood rather than today." },
        { title: "Equal Footing", line: "'I'm okay, you're okay' - neither talking down nor shrinking small." },
      ],
    },
    science: {
      whyItWorks:
        "Communication patterns are reciprocal: a sharp or parental tone reliably hooks a defensive or pulled-back response. Shifting just one side back to calm Adult tone breaks the loop.",
      keyFindings: [
        "Vocal pace and tone account for a large share of whether listeners feel respected during disagreement.",
        "Crossing a reactive loop with a steady, matter-of-fact voice resets conversational rhythm quickly.",
      ],
    },
    practice: {
      spotIt: "You notice your tone turning lecturing, defensive, or quietly sulky after tension.",
      microRep: "Lower your shoulders, slow your speaking speed by 15%, and speak to the other person as an equal teammate.",
      phrase: "Let's both take a breath and look at this together as a team - what feels fair to both of us?",
    },
    forYou: {
      strong: "You speak reliably from a grounded, equal-footing Adult stance - steady and respectful.",
      moderate: "You hold an Adult voice most of the time, with occasional quiet pull-back after rough spots.",
      growth: "Heat can pull you out of your calm Adult voice quickly right now. Slowing your cadence by one beat brings you right back.",
    },
  },
  ifs: {
    id: "ifs",
    origin: "Dr. Richard Schwartz · 1980s–present",
    oneLiner: "Noticing when a protective part steps in - so your calm, steady Self can lead.",
    philosophy: {
      bigIdea:
        "IFS teaches that you aren't just one monolithic mood - you have protective 'parts' (the Defender, the Pleaser, the Withdrawer) trying hard to keep tender hurts safe, and beneath them all is a calm, curious core Self.",
      pillars: [
        { title: "Protectors", line: "Parts that defend, over-explain, or shut down - always trying to shield you." },
        { title: "Tender Parts", line: "Older hurts underneath (fear of rejection, feeling unseen) that protectors guard." },
        { title: "Calm Self", line: "Your steady inner leader - marked by calm, curiosity, clarity, and compassion." },
      ],
    },
    science: {
      whyItWorks:
        "Saying 'a part of me feels guarded' instead of 'I am angry' creates immediate emotional unblending - engaging observant awareness instead of getting swept away by a single protective impulse.",
      keyFindings: [
        "Clinical trials show IFS significantly lowers emotional reactivity and improves self-compassion.",
        "Thanking a protective impulse instead of fighting it lowers internal tension much faster.",
      ],
    },
    practice: {
      spotIt: "An instant armor pops up mid-conversation - wanting to defend, shut down, or keep everyone happy at your own cost.",
      microRep: "Silently acknowledge the protector: 'I see you trying to protect me right now - thank you, I've got this.'",
      phrase: "Part of me wants to get defensive right now, so let me pause and listen from a calmer place.",
    },
    forYou: {
      strong: "You stay Self-led even during friction, noticing protective reflexes without letting them take the mic.",
      moderate: "You spot protective reflexes quickly; greeting them with curiosity softens them even sooner.",
      growth: "Protective parts step in fast to keep you safe right now. Simply naming 'a protective part just showed up' gives you instant breathing room.",
    },
  },
};

export const LENS_ORDER: FrameworkIconKey[] = [
  "polyvagal",
  "dbt",
  "act",
  "ta",
  "ifs",
  "cbt",
  "self_compassion",
  "mbt",
  "karpman",
  "gottman",
  "attachment",
  "bowen",
  "nvc",
  "eft",
];
