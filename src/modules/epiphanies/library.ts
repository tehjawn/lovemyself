import type { EpiphanyThemeId } from "@/types/mirror";

export interface EpiphanyThemeMeta {
  id: EpiphanyThemeId;
  label: string;
  shortLabel: string;
  toneClass: string;
}

export const EPIPHANY_THEMES: EpiphanyThemeMeta[] = [
  {
    id: "perspective",
    label: "Perspective",
    shortLabel: "Perspective",
    toneClass: "bg-emerald-500/12 text-emerald-200 border-emerald-400/25",
  },
  {
    id: "self_compassion",
    label: "Self-Compassion",
    shortLabel: "Self-Compassion",
    toneClass: "bg-amber-500/12 text-amber-200 border-amber-400/25",
  },
  {
    id: "boundaries",
    label: "Boundaries",
    shortLabel: "Boundaries",
    toneClass: "bg-cyan-500/12 text-cyan-200 border-cyan-400/25",
  },
  {
    id: "love_repair",
    label: "Love & Repair",
    shortLabel: "Love & Repair",
    toneClass: "bg-rose-500/12 text-rose-200 border-rose-400/25",
  },
  {
    id: "letting_go",
    label: "Letting Go",
    shortLabel: "Letting Go",
    toneClass: "bg-violet-500/12 text-violet-200 border-violet-400/25",
  },
  {
    id: "courage",
    label: "Courage",
    shortLabel: "Courage",
    toneClass: "bg-amber-500/12 text-amber-200 border-amber-400/25",
  },
  {
    id: "presence",
    label: "Presence",
    shortLabel: "Presence",
    toneClass: "bg-emerald-500/12 text-emerald-200 border-emerald-400/25",
  },
  {
    id: "growth",
    label: "Growth",
    shortLabel: "Growth",
    toneClass: "bg-indigo-500/12 text-indigo-200 border-indigo-400/25",
  },
];

export const VALID_EPIPHANY_THEMES = new Set<EpiphanyThemeId>(
  EPIPHANY_THEMES.map((t) => t.id)
);

export function getThemeMeta(theme: EpiphanyThemeId): EpiphanyThemeMeta {
  return EPIPHANY_THEMES.find((t) => t.id === theme) ?? EPIPHANY_THEMES[0];
}

export interface LibraryEpiphany {
  id: string;
  theme: EpiphanyThemeId;
  insight: string;
  author: string;
  era: string;
  whyItLands: string;
  starter?: boolean;
}

/**
 * 96 curated timeless epiphanies across 8 emotional maturity themes (12 per theme).
 * First 3 in each theme (24 total) are open immediately; the remaining 72 sit softly
 * as Unturned Pages that unlock organically through daily visits & real reflections
 * (with a zero-guilt "Browse all freely" toggle always available).
 */
export const TIMELESS_EPIPHANIES: LibraryEpiphany[] = [
  // ==================== PERSPECTIVE (12) ====================
  {
    id: "persp-01",
    theme: "perspective",
    starter: true,
    insight: "Between stimulus and response there is a space. In that space lies our power to choose our response.",
    author: "Viktor Frankl",
    era: "20th-century psychiatry",
    whyItLands: "Even a two-second breath widens the gap between being triggered and reacting on autopilot.",
  },
  {
    id: "persp-02",
    theme: "perspective",
    starter: true,
    insight: "We suffer more often in imagination than in reality.",
    author: "Seneca",
    era: "Stoic philosophy, 1st c. CE",
    whyItLands: "Most spiraling happens around stories our nervous system invents before anything has actually happened.",
  },
  {
    id: "persp-03",
    theme: "perspective",
    starter: true,
    insight: "Everything that irritates us about others can lead us to an understanding of ourselves.",
    author: "Carl Jung",
    era: "Analytical psychology, 20th c.",
    whyItLands: "A sharp flare of annoyance is often a lantern pointing to an unmet need or quiet rule we hold.",
  },
  {
    id: "persp-04",
    theme: "perspective",
    insight: "It is not events themselves that disturb us, but the judgments we attach to them.",
    author: "Epictetus",
    era: "Stoic philosophy, 1st c. CE",
    whyItLands: "Separating the plain facts from the story we tell ourselves takes half the heat out of a hard moment.",
  },
  {
    id: "persp-05",
    theme: "perspective",
    insight: "We do not see things as they are; we see them as we are.",
    author: "Anais Nin",
    era: "Literature, 20th c.",
    whyItLands: "When we are exhausted or guarded, even a neutral tone can sound like rejection.",
  },
  {
    id: "persp-06",
    theme: "perspective",
    insight: "What you are looking for is often what is looking.",
    author: "Francis of Assisi",
    era: "Contemplative tradition, 13th c.",
    whyItLands: "The steadiness we hope someone else will hand us is already quietly present when we pause.",
  },
  {
    id: "persp-07",
    theme: "perspective",
    insight: "When you change the way you look at things, the things you look at change.",
    author: "Wayne Dyer",
    era: "Modern psychology, 20th c.",
    whyItLands: "Treating a hard conversation as a shared puzzle instead of a courtroom softens both sides.",
  },
  {
    id: "persp-08",
    theme: "perspective",
    insight: "The eye sees only what the mind is prepared to comprehend.",
    author: "Robertson Davies",
    era: "Literature, 20th c.",
    whyItLands: "As our self-awareness deepens, we begin spotting old loops minutes earlier than we used to.",
  },
  {
    id: "persp-09",
    theme: "perspective",
    insight: "You have power over your mind, not outside events. Realize this, and you will find strength.",
    author: "Marcus Aurelius",
    era: "Stoic philosophy, 2nd c. CE",
    whyItLands: "Peace grows the moment we stop trying to manage everyone else's mood and tend to our own.",
  },
  {
    id: "persp-10",
    theme: "perspective",
    insight: "Not everything that is faced can be changed, but nothing can be changed until it is faced.",
    author: "James Baldwin",
    era: "American literature, 20th c.",
    whyItLands: "Naming a painful truth gently is always kinder than pretending it isn't in the room.",
  },
  {
    id: "persp-11",
    theme: "perspective",
    insight: "A feeling is a messenger, not a verdict.",
    author: "Susan David",
    era: "Emotional agility, 21st c.",
    whyItLands: "Feeling anxious or stung tells you what you care about; it doesn't have to drive the steering wheel.",
  },
  {
    id: "persp-12",
    theme: "perspective",
    insight: "The real voyage of discovery consists not in seeking new landscapes, but in having new eyes.",
    author: "Marcel Proust",
    era: "French literature, 20th c.",
    whyItLands: "Maturity rarely requires a brand-new life; it asks for gentler, clearer attention to the one we have.",
  },

  // ==================== SELF-COMPASSION (12) ====================
  {
    id: "comp-01",
    theme: "self_compassion",
    starter: true,
    insight: "The curious paradox is that when I accept myself just as I am, then I can change.",
    author: "Carl Rogers",
    era: "Humanistic psychology, 20th c.",
    whyItLands: "Shame freezes us in old habits; quiet self-acceptance creates enough safety to actually grow.",
  },
  {
    id: "comp-02",
    theme: "self_compassion",
    starter: true,
    insight: "Talk to yourself the way you would speak to a dear friend who is having a hard day.",
    author: "Kristin Neff",
    era: "Self-compassion research, 21st c.",
    whyItLands: "Inner harshness doesn't make us wiser; it only makes us more defensive and tired.",
  },
  {
    id: "comp-03",
    theme: "self_compassion",
    starter: true,
    insight: "You yourself, as much as anybody in the entire universe, deserve your love and affection.",
    author: "Sharon Salzberg",
    era: "Mindfulness tradition, 20th c.",
    whyItLands: "Self-kindness isn't selfishness; it's the ground that makes genuine kindness toward others possible.",
  },
  {
    id: "comp-04",
    theme: "self_compassion",
    insight: "Compassion is not a relationship between the healer and the wounded. It is a relationship between equals.",
    author: "Pema Chodron",
    era: "Contemplative wisdom, 20th c.",
    whyItLands: "We don't have to 'fix' our tender parts to be worthy of respect and patience.",
  },
  {
    id: "comp-05",
    theme: "self_compassion",
    insight: "Nothing in nature blooms all year. Be patient with your quieter seasons.",
    author: "Folk Proverb",
    era: "Timeless proverb",
    whyItLands: "Low-energy days aren't regression; they are part of how a human nervous system recovers.",
  },
  {
    id: "comp-06",
    theme: "self_compassion",
    insight: "Your coping patterns once kept you safe. You can thank them while outgrowing them.",
    author: "Gabor Mate",
    era: "Trauma & healing, 21st c.",
    whyItLands: "Defensiveness or shutting down wasn't a character flaw; it was old armor you no longer need as much.",
  },
  {
    id: "comp-07",
    theme: "self_compassion",
    insight: "You do not have to be good. You only have to let the soft animal of your body love what it loves.",
    author: "Mary Oliver",
    era: "American poetry, 20th c.",
    whyItLands: "Perfectionism keeps us tense; gentleness lets us exhale and be honest.",
  },
  {
    id: "comp-08",
    theme: "self_compassion",
    insight: "Perhaps all the dragons in our lives are princesses who are only waiting to see us act with beauty and courage.",
    author: "Rainer Maria Rilke",
    era: "Letters to a Young Poet, 1903",
    whyItLands: "The feelings we dread most soften the moment we meet them with curiosity instead of panic.",
  },
  {
    id: "comp-09",
    theme: "self_compassion",
    insight: "Owning our story and loving ourselves through that process is the bravest thing we will ever do.",
    author: "Brene Brown",
    era: "Vulnerability research, 21st c.",
    whyItLands: "Accountability feels much lighter when it is paired with warmth instead of self-punishment.",
  },
  {
    id: "comp-10",
    theme: "self_compassion",
    insight: "The wound is the place where the light enters you.",
    author: "Rumi",
    era: "Persian poetry, 13th c.",
    whyItLands: "Our tenderest memories often become the exact source of our deepest empathy.",
  },
  {
    id: "comp-11",
    theme: "self_compassion",
    insight: "Radical acceptance is clearly recognizing what is happening inside us and regarding it with an open heart.",
    author: "Tara Brach",
    era: "Mindfulness psychology, 21st c.",
    whyItLands: "Saying 'this is hard right now' without fighting the feeling immediately lowers inner friction.",
  },
  {
    id: "comp-12",
    theme: "self_compassion",
    insight: "Forgive yourself for not knowing what you didn't know before you learned it.",
    author: "Maya Angelou",
    era: "American literature, 20th c.",
    whyItLands: "Do the best you can until you know better, and when you know better, do better without cruelty to your past self.",
  },

  // ==================== BOUNDARIES (12) ====================
  {
    id: "bound-01",
    theme: "boundaries",
    starter: true,
    insight: "Clear is kind. Unclear is unkind.",
    author: "Brene Brown",
    era: "Leadership & psychology, 21st c.",
    whyItLands: "Hinting to avoid awkwardness usually creates bigger resentment later; plain warmth respects everyone.",
  },
  {
    id: "bound-02",
    theme: "boundaries",
    starter: true,
    insight: "Daring to set boundaries is about having the courage to love ourselves, even when we risk disappointing others.",
    author: "Brene Brown",
    era: "Psychology, 21st c.",
    whyItLands: "Someone feeling briefly disappointed by your honest 'no' is healthier than you silently resenting a forced 'yes'.",
  },
  {
    id: "bound-03",
    theme: "boundaries",
    starter: true,
    insight: "A boundary is not a wall to keep others out; it is the distance at which I can love both you and myself.",
    author: "Prentis Hemphill",
    era: "Somatic healing, 21st c.",
    whyItLands: "Healthy limits actually protect closeness by keeping exhaustion and bitterness from creeping in.",
  },
  {
    id: "bound-04",
    theme: "boundaries",
    insight: "When we fail to set boundaries and hold people accountable, we feel used and mistreated.",
    author: "Harriet Lerner",
    era: "Family systems therapy, 20th c.",
    whyItLands: "Naming what works for you early prevents quiet scorekeeping down the road.",
  },
  {
    id: "bound-05",
    theme: "boundaries",
    insight: "You are allowed to be both a compassionate person and a person with firm limits.",
    author: "Nedra Glover Tawwab",
    era: "Relational therapy, 21st c.",
    whyItLands: "Kindness and directness are not opposites; together they create real trust.",
  },
  {
    id: "bound-06",
    theme: "boundaries",
    insight: "No is a complete sentence, though a warm 'no' with no over-explaining is an art form.",
    author: "Anne Lamott",
    era: "Contemporary literature, 20th c.",
    whyItLands: "Over-explaining invites negotiation; two calm sentences honor both your time and theirs.",
  },
  {
    id: "bound-07",
    theme: "boundaries",
    insight: "Differentiation is the ability to stay connected to someone you love without losing your own center.",
    author: "Murray Bowen",
    era: "Family systems theory, 20th c.",
    whyItLands: "You can care deeply about a partner's rough day without absorbing it as your personal fault.",
  },
  {
    id: "bound-08",
    theme: "boundaries",
    insight: "What you allow is what will continue, and what you name calmly is what can shift.",
    author: "Henry Cloud",
    era: "Relational psychology, 20th c.",
    whyItLands: "People rarely read our minds; telling them what you need gives the relationship a fair chance.",
  },
  {
    id: "bound-09",
    theme: "boundaries",
    insight: "Givers need to set limits because takers rarely do.",
    author: "Rachel Wolchin",
    era: "Contemporary essays, 21st c.",
    whyItLands: "Protecting your energy ensures your generosity stays genuine rather than depleted.",
  },
  {
    id: "bound-10",
    theme: "boundaries",
    insight: "Never respond to an angry person with a fiery comeback; step back and protect your own steadiness first.",
    author: "Lao Tzu",
    era: "Taoist philosophy, 6th c. BCE",
    whyItLands: "Declining to escalate is one of the strongest boundaries you can hold in any room.",
  },
  {
    id: "bound-11",
    theme: "boundaries",
    insight: "Compassion without limits turns into exhaustion; limits without compassion turn into armor.",
    author: "Clinical Wisdom",
    era: "Modern psychotherapy",
    whyItLands: "Emotional maturity lives right in the warm middle: soft heart, steady spine.",
  },
  {
    id: "bound-12",
    theme: "boundaries",
    insight: "We teach people how to treat us through what we calmly reinforce, not through what we silently endure.",
    author: "Virginia Satir",
    era: "Family therapy, 20th c.",
    whyItLands: "Quiet self-respect invites mutual respect far better than silent martyrdom ever can.",
  },

  // ==================== LOVE & REPAIR (12) ====================
  {
    id: "love-01",
    theme: "love_repair",
    starter: true,
    insight: "The quality of our relationships is not measured by the absence of conflict, but by the grace of our repair.",
    author: "John Gottman",
    era: "Relationship science, 20th c.",
    whyItLands: "Every close pair misses each other sometimes; turning back toward each other afterward is what builds security.",
  },
  {
    id: "love-02",
    theme: "love_repair",
    starter: true,
    insight: "Beneath almost every sharp protest in love is a quieter question: Do I still matter to you?",
    author: "Sue Johnson",
    era: "Emotionally Focused Therapy, 21st c.",
    whyItLands: "Listening for the tender fear underneath someone's frustration turns a fight into a conversation.",
  },
  {
    id: "love-03",
    theme: "love_repair",
    starter: true,
    insight: "To love well is to be willing to be known, and to stay curious about who the other person is becoming.",
    author: "bell hooks",
    era: "All About Love, 2000",
    whyItLands: "Curiosity keeps long-term love alive long after assumptions would have made it feel small.",
  },
  {
    id: "love-04",
    theme: "love_repair",
    insight: "The quality of your relationships determines the quality of your life.",
    author: "Esther Perel",
    era: "Relational therapy, 21st c.",
    whyItLands: "Small daily bids for connection matter far more than rare grand gestures.",
  },
  {
    id: "love-05",
    theme: "love_repair",
    insight: "Most people do not listen with the intent to understand; they listen with the intent to reply.",
    author: "Stephen Covey",
    era: "Communication principles, 20th c.",
    whyItLands: "Dropping your prepared defense for sixty seconds can de-escalate an argument faster than any logic.",
  },
  {
    id: "love-06",
    theme: "love_repair",
    insight: "Behind every judgment is an unmet human need trying clumsily to speak.",
    author: "Marshall Rosenberg",
    era: "Nonviolent Communication, 20th c.",
    whyItLands: "Translating 'you never listen' into 'I'm feeling lonely and really want to feel heard' opens the door.",
  },
  {
    id: "love-07",
    theme: "love_repair",
    insight: "Love does not consist of gazing at each other, but in looking outward together in the same direction.",
    author: "Antoine de Saint-Exupery",
    era: "French literature, 20th c.",
    whyItLands: "When friction hits, remembering 'we are on the same team against the problem' changes everything.",
  },
  {
    id: "love-08",
    theme: "love_repair",
    insight: "A real apology has no 'but' in it; it names the impact, owns your part, and cares about their experience.",
    author: "Harriet Lerner",
    era: "Why Won't You Apologize?, 21st c.",
    whyItLands: "Defending your intention right after saying sorry erases the repair; let their hurt be heard first.",
  },
  {
    id: "love-09",
    theme: "love_repair",
    insight: "Love consists in this: that two solitudes protect and touch and greet each other.",
    author: "Rainer Maria Rilke",
    era: "German poetry, early 20th c.",
    whyItLands: "Healthy closeness honors both togetherness and each person's breathing room.",
  },
  {
    id: "love-10",
    theme: "love_repair",
    insight: "When we are truly heard, we feel less alone in the universe, and our armor falls away on its own.",
    author: "Carl Rogers",
    era: "Client-centered therapy, 20th c.",
    whyItLands: "You don't always have to fix someone's problem; reflecting back that you get it is often the whole gift.",
  },
  {
    id: "love-11",
    theme: "love_repair",
    insight: "Understanding is love's other name. If you don't understand, you cannot love deeply.",
    author: "Thich Nhat Hanh",
    era: "Engaged Buddhism, 20th c.",
    whyItLands: "Asking 'help me see how that felt from your side' is one of the most loving questions you can ask.",
  },
  {
    id: "love-12",
    theme: "love_repair",
    insight: "Kindness in conflict is not weakness; it is refusing to break what you still intend to hold tomorrow.",
    author: "Terrence Real",
    era: "Relational life therapy, 21st c.",
    whyItLands: "Winning an argument at the cost of emotional safety means both people lose.",
  },

  // ==================== LETTING GO (12) ====================
  {
    id: "letgo-01",
    theme: "letting_go",
    starter: true,
    insight: "By letting it go, it all gets done. The world is won by those who let it go.",
    author: "Lao Tzu",
    era: "Tao Te Ching, 6th c. BCE",
    whyItLands: "White-knuckling outcomes exhausts us; loosening our grip brings back clarity and ease.",
  },
  {
    id: "letgo-02",
    theme: "letting_go",
    starter: true,
    insight: "Holding onto resentment is like drinking poison and waiting for the other person to feel it.",
    author: "Contemplative Proverb",
    era: "Eastern wisdom tradition",
    whyItLands: "Releasing a grudge isn't excusing bad behavior; it's refusing to keep paying rent to an old hurt.",
  },
  {
    id: "letgo-03",
    theme: "letting_go",
    starter: true,
    insight: "Some things are up to us, and some things are not up to us. Peace begins the moment we sort the two.",
    author: "Epictetus",
    era: "Enchiridion, 2nd c. CE",
    whyItLands: "Pouring energy only into what you can actually choose frees up enormous mental space.",
  },
  {
    id: "letgo-04",
    theme: "letting_go",
    insight: "You cannot stop the waves, but you can learn how to surf.",
    author: "Jon Kabat-Zinn",
    era: "Mindfulness medicine, 20th c.",
    whyItLands: "Difficult moods crest and pass on their own when we stop fighting them.",
  },
  {
    id: "letgo-05",
    theme: "letting_go",
    insight: "We must be willing to let go of the life we planned so as to have the life that is waiting for us.",
    author: "Joseph Campbell",
    era: "Comparative mythology, 20th c.",
    whyItLands: "Grieving how we hoped something would go makes room for what is actually good right here.",
  },
  {
    id: "letgo-06",
    theme: "letting_go",
    insight: "Let go of who you think you're supposed to be and embrace who you actually are.",
    author: "Brene Brown",
    era: "Psychology, 21st c.",
    whyItLands: "Performing a polished version of yourself is tiring; showing up honestly invites real connection.",
  },
  {
    id: "letgo-07",
    theme: "letting_go",
    insight: "When I let go of what I am, I become what I might be.",
    author: "Lao Tzu",
    era: "Taoist philosophy, 6th c. BCE",
    whyItLands: "Outgrowing an old label ('I'm just defensive' or 'I'm bad at conflict') starts by holding it lightly.",
  },
  {
    id: "letgo-08",
    theme: "letting_go",
    insight: "Grief turns out to be a place none of us know until we reach it, and it softens when we stop rushing it.",
    author: "Joan Didion",
    era: "American essays, 21st c.",
    whyItLands: "Letting sadness move at its own honest pace is how it eventually clears.",
  },
  {
    id: "letgo-09",
    theme: "letting_go",
    insight: "Do not dwell in the past, do not dream of the future; concentrate the mind on the present moment.",
    author: "Dhammapada Tradition",
    era: "Early Buddhist teaching",
    whyItLands: "Replaying yesterday's argument ten times won't change what was said, only how tired you feel today.",
  },
  {
    id: "letgo-10",
    theme: "letting_go",
    insight: "Peace comes when you stop asking people to be someone they have already shown you they are not.",
    author: "Maya Angelou",
    era: "American literature, 20th c.",
    whyItLands: "Seeing someone clearly - without fantasy or bitterness - lets you choose your closeness wisely.",
  },
  {
    id: "letgo-11",
    theme: "letting_go",
    insight: "Sometimes the bravest form of strength is setting down the need to have the last word.",
    author: "Marcus Aurelius",
    era: "Meditations, 2nd c. CE",
    whyItLands: "Walking away from a pointless score-settling loop preserves your dignity and your evening.",
  },
  {
    id: "letgo-12",
    theme: "letting_go",
    insight: "Nothing is permanent, not even our hardest nights.",
    author: "Pema Chodron",
    era: "Contemplative wisdom, 20th c.",
    whyItLands: "When emotions feel permanent at 11pm, morning almost always brings softer perspective.",
  },

  // ==================== COURAGE (12) ====================
  {
    id: "cour-01",
    theme: "courage",
    starter: true,
    insight: "Vulnerability is not winning or losing; it is having the courage to show up when you cannot control the outcome.",
    author: "Brene Brown",
    era: "Psychology, 21st c.",
    whyItLands: "Saying 'that hurt my feelings' without armor is one of the bravest everyday acts there is.",
  },
  {
    id: "cour-02",
    theme: "courage",
    starter: true,
    insight: "Courage doesn't always roar. Sometimes courage is the quiet voice at the end of the day saying, 'I will try again tomorrow.'",
    author: "Mary Anne Radmacher",
    era: "Contemporary essays, 20th c.",
    whyItLands: "Quiet persistence after an imperfect day builds far more maturity than trying to be flawless.",
  },
  {
    id: "cour-03",
    theme: "courage",
    starter: true,
    insight: "The cave you fear to enter holds the treasure you seek.",
    author: "Joseph Campbell",
    era: "Mythology & psychology, 20th c.",
    whyItLands: "The one honest conversation we've been avoiding is usually the exact thing that brings relief.",
  },
  {
    id: "cour-04",
    theme: "courage",
    insight: "To dare is to lose one's footing momentarily. Not to dare is to lose oneself.",
    author: "Soren Kierkegaard",
    era: "Existential philosophy, 19th c.",
    whyItLands: "Small honest risks keep us feeling alive and true to ourselves.",
  },
  {
    id: "cour-05",
    theme: "courage",
    insight: "In the midst of winter, I found there was, within me, an invincible summer.",
    author: "Albert Camus",
    era: "French philosophy, 20th c.",
    whyItLands: "Even in heavy stretches, there is a quiet steadiness in you that has survived every hard day so far.",
  },
  {
    id: "cour-06",
    theme: "courage",
    insight: "And the day came when the risk to remain tight in a bud was more painful than the risk it took to blossom.",
    author: "Anais Nin",
    era: "Literature, 20th c.",
    whyItLands: "Staying guarded feels safe in the short term, yet opening up gently is where real relief lives.",
  },
  {
    id: "cour-07",
    theme: "courage",
    insight: "Do the thing you fear to do, and keep on doing it; that is the quickest way to conquer fear.",
    author: "Eleanor Roosevelt",
    era: "20th-century civic wisdom",
    whyItLands: "Each time you speak plainly and survive the discomfort, your nervous system learns you're safe.",
  },
  {
    id: "cour-08",
    theme: "courage",
    insight: "Tell the truth gently, even if your voice shakes.",
    author: "Maggie Kuhn",
    era: "Civic leadership, 20th c.",
    whyItLands: "You don't have to feel fearless before speaking honestly; sincerity matters more than polish.",
  },
  {
    id: "cour-09",
    theme: "courage",
    insight: "Real strength is staying soft when everything around you is inviting you to harden.",
    author: "David Whyte",
    era: "Poetry & philosophy, 21st c.",
    whyItLands: "Cynicism is easy armor; staying warm and discerning takes genuine maturity.",
  },
  {
    id: "cour-10",
    theme: "courage",
    insight: "Asking for help is not a sign of defeat; it is refusing to stay stuck alone.",
    author: "Charlie Mackesy",
    era: "Contemporary art & essays, 21st c.",
    whyItLands: "Letting someone show up for you deepens trust far more than pretending you never need anyone.",
  },
  {
    id: "cour-11",
    theme: "courage",
    insight: "We must accept finite disappointment, but never lose infinite hope.",
    author: "Martin Luther King Jr.",
    era: "20th-century leadership",
    whyItLands: "One rough conversation doesn't define a relationship or your trajectory.",
  },
  {
    id: "cour-12",
    theme: "courage",
    insight: "Courage is the willingness to be seen imperfectly rather than hiding behind being right.",
    author: "Alain de Botton",
    era: "The School of Life, 21st c.",
    whyItLands: "Admitting 'I got defensive just now' disarms almost every standoff in seconds.",
  },

  // ==================== PRESENCE (12) ====================
  {
    id: "pres-01",
    theme: "presence",
    starter: true,
    insight: "Feelings come and go like clouds in a windy sky. Conscious breathing is my anchor.",
    author: "Thich Nhat Hanh",
    era: "Mindfulness tradition, 20th c.",
    whyItLands: "Returning to one slow exhale interrupts racing thoughts faster than trying to out-think them.",
  },
  {
    id: "pres-02",
    theme: "presence",
    starter: true,
    insight: "Attention is the rarest and purest form of generosity.",
    author: "Simone Weil",
    era: "French philosophy, 20th c.",
    whyItLands: "Putting down your phone and really looking at someone says 'you matter' louder than words.",
  },
  {
    id: "pres-03",
    theme: "presence",
    starter: true,
    insight: "Be where your feet are.",
    author: "Contemplative Maxim",
    era: "Somatic grounding wisdom",
    whyItLands: "Notice the floor beneath you and the room around you; right now is usually much calmer than your thoughts.",
  },
  {
    id: "pres-04",
    theme: "presence",
    insight: "The body keeps the score long before the mind finds words for what it felt.",
    author: "Bessel van der Kolk",
    era: "Somatic trauma research, 21st c.",
    whyItLands: "A tight jaw or clenched stomach is an early friendly signal to pause before speaking.",
  },
  {
    id: "pres-05",
    theme: "presence",
    insight: "Nature does not hurry, yet everything is accomplished.",
    author: "Lao Tzu",
    era: "Taoist philosophy, 6th c. BCE",
    whyItLands: "Urgency is often anxiety in disguise; slowing down rarely costs what we fear it will.",
  },
  {
    id: "pres-06",
    theme: "presence",
    insight: "Almost everything will work again if you unplug it for a few minutes, including you.",
    author: "Anne Lamott",
    era: "Contemporary essays, 21st c.",
    whyItLands: "A ten-minute quiet reset can save an entire evening from spiraling.",
  },
  {
    id: "pres-07",
    theme: "presence",
    insight: "In the rush to return to normal, use this pause to notice which parts are worth carrying forward.",
    author: "Sonya Renee Taylor",
    era: "Contemporary essays, 21st c.",
    whyItLands: "Checking in daily turns living on autopilot into choosing your rhythm intentionally.",
  },
  {
    id: "pres-08",
    theme: "presence",
    insight: "Silence isn't empty; it is full of answers we can only hear once we stop scrambling.",
    author: "Zen Proverb",
    era: "East Asian contemplative wisdom",
    whyItLands: "You don't have to fill every quiet gap in a conversation; let thoughts breathe.",
  },
  {
    id: "pres-09",
    theme: "presence",
    insight: "How we spend our days is, of course, how we spend our lives.",
    author: "Annie Dillard",
    era: "American literature, 20th c.",
    whyItLands: "Tiny moments of steadiness, warmth, and honesty are the real substance of a good life.",
  },
  {
    id: "pres-10",
    theme: "presence",
    insight: "Rest is not a reward you earn after burning out; it is part of staying human.",
    author: "Tricia Hersey",
    era: "Contemporary wellness, 21st c.",
    whyItLands: "Most sharp reactivity happens when we are hungry, underslept, or stretched too thin.",
  },
  {
    id: "pres-11",
    theme: "presence",
    insight: "When you realize there is nothing lacking right in this breath, the whole world belongs to you.",
    author: "Lao Tzu",
    era: "Tao Te Ching, 6th c. BCE",
    whyItLands: "Gratitude for one small ordinary thing shifts the nervous system from scarcity to safety.",
  },
  {
    id: "pres-12",
    theme: "presence",
    insight: "To pay attention, this is our endless and proper work.",
    author: "Mary Oliver",
    era: "American poetry, 20th c.",
    whyItLands: "Noticing your mood gently without judging it is already half of emotional maturity.",
  },

  // ==================== GROWTH (12) ====================
  {
    id: "grow-01",
    theme: "growth",
    starter: true,
    insight: "Be patient toward all that is unsolved in your heart and try to love the questions themselves.",
    author: "Rainer Maria Rilke",
    era: "Letters to a Young Poet, 1903",
    whyItLands: "You don't have to have every pattern solved today; living the questions slowly transforms you.",
  },
  {
    id: "grow-02",
    theme: "growth",
    starter: true,
    insight: "Emotional maturity is noticing the old reflex rise up, smiling at it, and choosing a kinder path anyway.",
    author: "Modern Relational Wisdom",
    era: "Contemporary psychology",
    whyItLands: "Growth isn't never getting triggered; it's recovering faster and causing less harm when you do.",
  },
  {
    id: "grow-03",
    theme: "growth",
    starter: true,
    insight: "Knowing others is intelligence; knowing yourself is true wisdom.",
    author: "Lao Tzu",
    era: "Tao Te Ching, 6th c. BCE",
    whyItLands: "Understanding your own soft spots gives you freedom instead of letting them run you from behind the curtain.",
  },
  {
    id: "grow-04",
    theme: "growth",
    insight: "Until you make the unconscious conscious, it will direct your life and you will call it fate.",
    author: "Carl Jung",
    era: "Analytical psychology, 20th c.",
    whyItLands: "Every time you name a repeating pattern, it loses a little bit of its automatic pull.",
  },
  {
    id: "grow-05",
    theme: "growth",
    insight: "We are what we repeatedly do. Excellence, then, is not an act, but a gentle habit.",
    author: "Will Durant (on Aristotle)",
    era: "Classical philosophy",
    whyItLands: "Small daily reps - one pause, one honest sentence, one quick repair - quietly rewire everything.",
  },
  {
    id: "grow-06",
    theme: "growth",
    insight: "Waste no more time arguing about what a good person should be. Quietly practice being one.",
    author: "Marcus Aurelius",
    era: "Meditations, 2nd c. CE",
    whyItLands: "One real moment of restraint beats ten hours of analyzing how we wish we reacted.",
  },
  {
    id: "grow-07",
    theme: "growth",
    insight: "Growth often feels uncomfortable right before it feels like freedom.",
    author: "Harriet Lerner",
    era: "Psychology, 20th c.",
    whyItLands: "If speaking plainly or holding a calm boundary feels awkward at first, that just means it's new.",
  },
  {
    id: "grow-08",
    theme: "growth",
    insight: "Life can only be understood backwards, but it must be lived forwards.",
    author: "Soren Kierkegaard",
    era: "Philosophy, 19th c.",
    whyItLands: "Look back at your journey with kindness to learn, then step forward lightly without regret.",
  },
  {
    id: "grow-09",
    theme: "growth",
    insight: "It takes courage to grow up and become who you really are.",
    author: "E. E. Cummings",
    era: "American poetry, 20th c.",
    whyItLands: "Letting go of people-pleasing or armor reveals a steadier, warmer version of yourself.",
  },
  {
    id: "grow-10",
    theme: "growth",
    insight: "The privilege of a lifetime is to become who you truly are.",
    author: "Carl Jung",
    era: "Analytical psychology, 20th c.",
    whyItLands: "Every honest reflection brings your outer words closer into alignment with your inner values.",
  },
  {
    id: "grow-11",
    theme: "growth",
    insight: "Small shifts repeated calmly over months create changes you once thought impossible.",
    author: "James Clear",
    era: "Behavioral psychology, 21st c.",
    whyItLands: "Consistency beats intensity; a 20-second check-in you actually do changes more than a grand resolution.",
  },
  {
    id: "grow-12",
    theme: "growth",
    insight: "What we practice at the small scale sets the pattern for the whole.",
    author: "Adrienne Maree Brown",
    era: "Emergent Strategy, 21st c.",
    whyItLands: "How you treat yourself in a tiny moment of frustration is how you'll show up in life's biggest ones.",
  },
];

export const STARTER_LIBRARY_IDS = new Set(
  TIMELESS_EPIPHANIES.filter((e) => e.starter).map((e) => e.id)
);

export interface EpiphanyLibraryState {
  unlockedIds: string[];
  lastDailyTurnDate: string | null;
  browseAll: boolean;
}

export interface EpiphanyActivityCounts {
  checkIns: number;
  wins: number;
  practice: number;
  assessments: number;
  personalEpiphanies: number;
}

/**
 * Computes how many Unturned Pages the user can currently turn open.
 * - Starts with 24 open starter pages (3 per theme)
 * - Every real reflection/win/practice/epiphany earns +2 turns (retroactive to history!)
 * - Plus 1 free Daily Turn every new calendar day
 */
export function computeAvailableTurns(
  state: EpiphanyLibraryState,
  counts: EpiphanyActivityCounts,
  todayKey: string
): {
  openCount: number;
  totalCount: number;
  remainingLockedCount: number;
  availableTurns: number;
  dailyTurnReady: boolean;
  nextTurnHint: string;
} {
  const unlockedSet = new Set([...STARTER_LIBRARY_IDS, ...state.unlockedIds]);
  const totalCount = TIMELESS_EPIPHANIES.length;
  const openCount = state.browseAll ? totalCount : unlockedSet.size;
  const remainingLockedCount = Math.max(0, totalCount - unlockedSet.size);

  if (state.browseAll || remainingLockedCount === 0) {
    return {
      openCount,
      totalCount,
      remainingLockedCount: 0,
      availableTurns: 0,
      dailyTurnReady: false,
      nextTurnHint: "All 96 timeless epiphanies are open to read.",
    };
  }

  const totalActivity =
    counts.checkIns +
    counts.wins +
    counts.practice +
    counts.assessments +
    counts.personalEpiphanies;

  // Earned milestone budget (+2 per real reflection/win/epiphany) + 1 free welcome turn
  const earnedNonStarterBudget = totalActivity * 2 + 1;
  const spentNonStarter = state.unlockedIds.filter(
    (id) => !STARTER_LIBRARY_IDS.has(id)
  ).length;

  const dailyTurnReady = state.lastDailyTurnDate !== todayKey;
  const milestoneTurns = Math.max(0, earnedNonStarterBudget - spentNonStarter);
  const rawAvailable = milestoneTurns + (dailyTurnReady ? 1 : 0);
  const availableTurns = Math.min(remainingLockedCount, rawAvailable);

  const nextTurnHint =
    availableTurns > 0
      ? dailyTurnReady
        ? "Your daily page is ready to turn."
        : `${availableTurns} page${availableTurns === 1 ? "" : "s"} unlocked from your reflections.`
      : "A new page opens tomorrow, or anytime you log a pulse, win, or epiphany.";

  return {
    openCount,
    totalCount,
    remainingLockedCount,
    availableTurns,
    dailyTurnReady,
    nextTurnHint,
  };
}
