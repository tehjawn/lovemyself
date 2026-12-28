import type { DimensionId } from "@/modules/assessment/types";

export interface QuietChatTurn {
  incoming: string;
  grounded: string;
  mixed: string;
  reactive: string;
  insight: string;
}

export interface QuietChatThread {
  id: string;
  title: string;
  dimension: DimensionId;
  dimensionLabel:
    | "Non-Reactive"
    | "Directness"
    | "Ownership"
    | "Autonomy"
    | "De-escalation"
    | "Repair";
  hook: string;
  turns: [QuietChatTurn, QuietChatTurn, QuietChatTurn];
  closingReply: string;
}

export const QUIET_KEYS_THREADS: QuietChatThread[] = [
  {
    id: "dry-text-shift",
    title: "The Dry Reply",
    dimension: "non_reactive",
    dimensionLabel: "Non-Reactive",
    hook: "Your partner usually texts warmly, but suddenly replies with one letter.",
    turns: [
      {
        incoming: "k",
        grounded:
          "Sounds good. Let me know if you need anything from the store tonight.",
        mixed: "Hey are you mad at me? You seem really annoyed right now.",
        reactive: "Cool, thanks for the super helpful reply.",
        insight:
          "Don't chase or escalate a flat text before you have actual facts.",
      },
      {
        incoming:
          "Not mad, sorry. Work just completely blew up and I'm slammed.",
        grounded:
          "Got it, no worries at all. I'll handle dinner so you can focus.",
        mixed:
          "Oh thank god, I was spiraling thinking I did something wrong.",
        reactive:
          "You could have just said you were busy instead of sending k.",
        insight:
          "Accepting their explanation calmly keeps the tension from sticking.",
      },
      {
        incoming: "Appreciate that. Probably won't be home till around 7:30.",
        grounded: "Works for me. Text me when you're heading out.",
        mixed:
          "Take your time, sorry again for double checking earlier!",
        reactive: "Great, another late night for me to eat alone.",
        insight: "Simple logistics and zero guilt keep both people steady.",
      },
    ],
    closingReply: "Will do, thanks for being cool about it.",
  },
  {
    id: "coworker-sharp-note",
    title: "Sharp Work Text",
    dimension: "non_reactive",
    dimensionLabel: "Non-Reactive",
    hook: "A coworker sends a blunt message about a shared slide deck.",
    turns: [
      {
        incoming:
          "Did you even check the Q3 numbers before putting them in?",
        grounded:
          "I pulled them from Tuesday's sheet. Which line looks off to you?",
        mixed:
          "Oh no, I'm so sorry! I rushed it and probably messed up.",
        reactive:
          "Maybe check who owns the data before coming at me like that.",
        insight: "Answering the practical question bypasses the jab completely.",
      },
      {
        incoming:
          "Row 14. The revised forecast went out yesterday afternoon.",
        grounded:
          "Found it, thanks for catching that. I'll swap in the updated numbers now.",
        mixed:
          "Ah I totally missed that email, my inbox is a disaster lately.",
        reactive:
          "Well nobody tagged me on the update, so I had no idea.",
        insight:
          "Fixing the issue directly beats trading blame over email chains.",
      },
      {
        incoming:
          "Thanks. Sorry if that first text came off blunt, I'm rushing to present.",
        grounded: "All good, I know it's tight. I'll ping you once it's live.",
        mixed:
          "No worries at all, I totally didn't take it personally or anything!",
        reactive: "Yeah it definitely came off pretty rude, just saying.",
        insight:
          "Brief grace lets a tense moment pass without dragging it out.",
      },
    ],
    closingReply: "Appreciate it, I'll refresh in five.",
  },
  {
    id: "seen-no-reply",
    title: "Left on Read",
    dimension: "non_reactive",
    dimensionLabel: "Non-Reactive",
    hook: "A close friend leaves your weekend invite on read for hours.",
    turns: [
      {
        incoming: "Sorry just seeing this. Probably gonna pass on Saturday.",
        grounded: "No problem at all. We'll catch you next time.",
        mixed:
          "Oh okay, did something happen? You usually love coming to these.",
        reactive:
          "You could have just said no earlier instead of leaving me waiting.",
        insight: "Letting a simple no stand shows you trust the friendship.",
      },
      {
        incoming:
          "Thanks for not making it a thing. Just feeling pretty drained this week.",
        grounded:
          "Totally get it. Hope you get some real rest this weekend.",
        mixed:
          "Want me to bring you food or hang out quietly instead? I don't mind!",
        reactive: "Must be nice to just bail whenever you're tired.",
        insight:
          "Support without hovering gives tired friends room to breathe.",
      },
      {
        incoming: "Yeah I just need to crash. Text me next week?",
        grounded: "Sounds good. I'll hit you up Tuesday to check in.",
        mixed: "Of course, I'm always here if you need to talk or vent!",
        reactive: "Sure, if you actually answer next time.",
        insight:
          "Matching their pace keeps the connection warm and low-pressure.",
      },
    ],
    closingReply: "Deal, talk Tuesday.",
  },
  {
    id: "roommate-dishes-direct",
    title: "The Sink Pile",
    dimension: "direct_expression",
    dimensionLabel: "Directness",
    hook: "Your roommate's pans have been sitting in the sink for two days.",
    turns: [
      {
        incoming: "Hey I'm grabbing takeout, want anything?",
        grounded:
          "I'm good, thanks. Could you clear your pans from the sink tonight so I can cook?",
        mixed:
          "I'm good! Also haha the kitchen is getting a little wild, maybe we should clean.",
        reactive:
          "No thanks, I can't even cook in there anyway with your mess everywhere.",
        insight:
          "Asking plainly for what you need skips hints and sarcasm.",
      },
      {
        incoming:
          "Oh yeah fair, I've been lazy about those. I'll knock them out after I eat.",
        grounded: "Thanks, I appreciate it. Just saves me moving them around.",
        mixed:
          "Sorry to bother you about it, I hate being the nagging roommate!",
        reactive:
          "Yeah, it's been two days, so after you eat would be great.",
        insight:
          "A simple thank you reinforces direct asks without apologizing for them.",
      },
      {
        incoming:
          "No problem, I'll soak the skillet first so it comes right off.",
        grounded: "Awesome. Enjoy your dinner.",
        mixed:
          "Thanks so much, you're the best, sorry again for bringing it up.",
        reactive: "Okay, I'll believe it when I see it.",
        insight:
          "Ending cleanly once it's resolved keeps roommate friction small.",
      },
    ],
    closingReply: "Will do, back in twenty.",
  },
  {
    id: "dating-mixed-signals",
    title: "Slow Fade Check-In",
    dimension: "direct_expression",
    dimensionLabel: "Directness",
    hook: "Someone you've seen three times suddenly keeps plans vague.",
    turns: [
      {
        incoming:
          "This week is crazy, maybe we can figure something out sometime soon.",
        grounded:
          "I've liked hanging out. Are you still interested in seeing each other, or keeping things casual?",
        mixed:
          "No worries at all! Whenever you're free, totally fine with me, no pressure.",
        reactive:
          "If you're not interested just say so instead of stringing me along.",
        insight:
          "Clear curiosity saves weeks of guessing and avoids sounding accusatory.",
      },
      {
        incoming:
          "Honestly I'm not sure I'm ready for anything consistent right now. Sorry I was vague.",
        grounded:
          "Thanks for being straight with me. I'm looking for something steady, so I'll leave it here.",
        mixed:
          "Oh that's totally okay, maybe we can still hang out as friends or see how it goes?",
        reactive:
          "Would have been nice to know that before we went out three times.",
        insight:
          "Stating what you want cleanly protects your time and self-respect.",
      },
      {
        incoming:
          "Fair enough, I respect that. Hope the rest of your week goes well.",
        grounded: "Thanks, you too. Take care.",
        mixed:
          "You too! Feel free to text me if you ever change your mind.",
        reactive: "Yeah whatever, good luck with that.",
        insight:
          "Closing with warmth and finality leaves zero awkward loose ends.",
      },
    ],
    closingReply: "Take care.",
  },
  {
    id: "sibling-money-ask",
    title: "Splitting the Gift",
    dimension: "direct_expression",
    dimensionLabel: "Directness",
    hook: "Your sibling volunteered you both for an expensive gift without asking.",
    turns: [
      {
        incoming:
          "Hey I ordered Mom's espresso machine, your half is $190!",
        grounded:
          "Wish you'd checked with me first. I can pitch in $80, not $190.",
        mixed:
          "Oh wow that's kind of a lot for me right now, I guess I can try...",
        reactive:
          "Are you serious? You don't just spend $190 of my money without asking.",
        insight:
          "Name the budget and the miss calmly instead of swallowing the cost.",
      },
      {
        incoming:
          "Oh man, I figured you'd be cool with it since it's a big birthday.",
        grounded:
          "I want to do something nice too, I just need a heads-up before we spend that much.",
        mixed:
          "I feel so bad saying no, maybe I can pay you the rest next month?",
        reactive:
          "That's the problem, you always assume I'll just cover whatever you pick.",
        insight:
          "Stating your limit plainly keeps it about the plan, not their character.",
      },
      {
        incoming:
          "Okay fair, I jumped the gun. $80 works and I'll cover the rest.",
        grounded: "Thanks for being cool about it. Sending the $80 now.",
        mixed: "Are you sure? I really don't want you to be mad at me.",
        reactive: "Good, just ask me next time.",
        insight:
          "Taking yes for an answer keeps the agreement light and clear.",
      },
    ],
    closingReply: "Got it, thanks. Next time I'll ask first.",
  },
  {
    id: "forgot-birthday-dinner",
    title: "Double-Booked Dinner",
    dimension: "ownership",
    dimensionLabel: "Ownership",
    hook: "You completely forgot your friend's birthday dinner until they texted.",
    turns: [
      {
        incoming: "Hey are you still on your way? We're at the table.",
        grounded:
          "I completely messed up and forgot to put tonight in my calendar. I'm really sorry.",
        mixed:
          "Oh my god my week has been absolute chaos and my app didn't remind me!",
        reactive:
          "Did you even text me the time today? I never saw a confirmation.",
        insight:
          "Owning the mistake in one clean line beats a string of excuses.",
      },
      {
        incoming:
          "Ugh, okay. I was really looking forward to seeing you tonight.",
        grounded:
          "I know, that was really thoughtless of me. I'm sorry I let you down tonight.",
        mixed:
          "I feel like the worst friend ever, I'll never forgive myself for this.",
        reactive:
          "I said I'm sorry, there's nothing I can do about it now.",
        insight:
          "Stay with their disappointment instead of making it about your guilt.",
      },
      {
        incoming:
          "It's fine, I'll catch you another time. Gotta get back to dinner.",
        grounded:
          "Enjoy your night. Dinner's on me next week whenever you're free.",
        mixed:
          "Wait don't be mad, should I still try to Uber over right now?",
        reactive: "Okay well let me know when you're over it.",
        insight:
          "Let them enjoy their evening and follow through with a concrete fix.",
      },
    ],
    closingReply: "Thanks, I'll text you Sunday.",
  },
  {
    id: "defensive-snappy-reply",
    title: "Walking Back Tone",
    dimension: "ownership",
    dimensionLabel: "Ownership",
    hook: "You got defensive during a chat and realize you owe your partner an apology.",
    turns: [
      {
        incoming:
          "I'm going to leave it alone for now since you seem irritated.",
        grounded:
          "You're right, I got snappy earlier. You brought up something fair and I got defensive. Sorry.",
        mixed:
          "I wasn't irritated, I just felt like you were attacking me out of nowhere.",
        reactive:
          "If you're going to shut down every time I disagree, fine.",
        insight:
          "Naming defensiveness quickly stops a small disagreement from hardening.",
      },
      {
        incoming:
          "Thanks for saying that. I wasn't trying to pick a fight.",
        grounded:
          "I know you weren't. I'm calm now and actually want to hear what you meant.",
        mixed:
          "I know, I'm just so stressed lately and everything feels like a lot.",
        reactive:
          "Well it felt like a fight, so maybe phrase it differently next time.",
        insight:
          "Reopening the topic calmly proves the apology is real, not a brush-off.",
      },
      {
        incoming:
          "Just felt like we hadn't talked about the trip budget yet and it stressed me out.",
        grounded:
          "That makes sense. Let's look at the numbers together after dinner tonight.",
        mixed:
          "Oh why didn't you just say that earlier! That would have been so easy.",
        reactive: "See, you didn't have to get worked up over that.",
        insight: "Moving straight to a shared plan builds real trust.",
      },
    ],
    closingReply: "Yeah, sounds good. Thanks.",
  },
  {
    id: "missed-work-handoff",
    title: "The Late Handoff",
    dimension: "ownership",
    dimensionLabel: "Ownership",
    hook: "You missed a deadline you promised a teammate earlier in the week.",
    turns: [
      {
        incoming:
          "Hey did you finish the client notes? The meeting is at 3.",
        grounded:
          "I didn't finish them on time, that's on me. I'm pulling them together now and will send by 2:30.",
        mixed:
          "Almost! Things kept popping up all morning and I totally lost track of time.",
        reactive:
          "I thought we said end of day, not before the 3 o'clock.",
        insight:
          "Lead with the fact, the ownership, and the exact delivery time.",
      },
      {
        incoming:
          "2:30 works, just tight since I wanted to skim them first.",
        grounded:
          "Totally fair. I'll send the summary bullets first by 2:15 so you're covered.",
        mixed:
          "I'm so sorry for stressing you out, I really dropped the ball here.",
        reactive: "Well 2:30 is the best I can do right now.",
        insight:
          "A practical workaround helps them more than extra self-blame.",
      },
      {
        incoming: "That helps a lot, thanks for flagging it cleanly.",
        grounded: "You got it. Sending the first pass shortly.",
        mixed:
          "Thank you so much for being so understanding, I promise it won't happen again!",
        reactive: "No problem, just glad it worked out.",
        insight:
          "Keep the close brisk and follow through on the time you promised.",
      },
    ],
    closingReply: "Sounds good, standing by.",
  },
  {
    id: "parent-guilt-visit",
    title: "Skipping Sunday Dinner",
    dimension: "autonomy",
    dimensionLabel: "Autonomy",
    hook: "Your mom texts guilt-tripping you after you decline Sunday dinner.",
    turns: [
      {
        incoming:
          "Oh okay. I guess you're just too busy for us lately.",
        grounded:
          "I'm not too busy for you. I need a quiet Sunday this week, and I'll come next weekend.",
        mixed:
          "No Mom I'm so sorry! Work has been insane and I barely slept all week!",
        reactive:
          "Please stop guilt-tripping me every time I can't make one dinner.",
        insight:
          "Say no warmly without defending your schedule or taking the guilt.",
      },
      {
        incoming: "I just miss seeing you, that's all.",
        grounded:
          "I miss you too. How about I bring dessert next Sunday at five?",
        mixed:
          "Fine, I guess I can swing by for an hour if it really matters that much.",
        reactive:
          "Well guilt-tripping doesn't make me want to come over more.",
        insight:
          "Warmth plus a firm plan keeps closeness intact while holding your no.",
      },
      {
        incoming:
          "Alright, five works. Let me know if you want me to make lasagna.",
        grounded: "Lasagna sounds great. See you then.",
        mixed:
          "You don't have to go out of your way, sorry again for missing this week!",
        reactive: "Sure, just don't change the time on me.",
        insight:
          "Pivot cleanly to the next confirmed plan without revisiting the guilt.",
      },
    ],
    closingReply: "Deal, love you.",
  },
  {
    id: "partner-asks-space",
    title: "Respecting Space",
    dimension: "autonomy",
    dimensionLabel: "Autonomy",
    hook: "Your partner says they need a quiet evening alone after a tense day.",
    turns: [
      {
        incoming:
          "Hey I'm really drained and just want to be alone tonight. Not about you.",
        grounded:
          "Sounds good. Take the night to recharge, I'll talk to you tomorrow.",
        mixed:
          "Okay, totally respect that! Just real quick though, are we still good?",
        reactive:
          "Must be nice to just tap out whenever things get hard.",
        insight:
          "Real respect gives space cleanly with zero sneaking in of check-ins.",
      },
      {
        incoming:
          "Thanks for not pushing. Probably going to turn my phone off for a bit.",
        grounded: "Good call. Enjoy the quiet.",
        mixed:
          "Wait okay, text me when you turn it back on just so I know you're okay?",
        reactive: "Cool, guess I'll just figure out my own night then.",
        insight:
          "Don't add conditions that undo the space you just offered.",
      },
      {
        incoming: "Appreciate it. See you tomorrow evening?",
        grounded: "Yeah, tomorrow works. Have a good night.",
        mixed:
          "Definitely! I'll be waiting all day to hear how you're feeling!",
        reactive: "If you actually feel like showing up, sure.",
        insight:
          "Calm reassurance lets them actually rest and come back ready.",
      },
    ],
    closingReply: "Thanks, goodnight.",
  },
  {
    id: "friend-mood-rescue",
    title: "Not Fixing Their Mood",
    dimension: "autonomy",
    dimensionLabel: "Autonomy",
    hook: "A friend keeps venting about the same job issue without changing anything.",
    turns: [
      {
        incoming:
          "I literally cannot stand my boss anymore. Everything is a disaster today.",
        grounded:
          "That sounds rough. Do you want to vent for a minute, or brainstorm a next step?",
        mixed:
          "Oh no! You should definitely quit, I can help you rewrite your resume right now!",
        reactive:
          "You say this every single week and never actually leave.",
        insight:
          "Asking what they want stops you from rescuing or lecturing.",
      },
      {
        incoming:
          "Honestly I just hate that nothing ever changes there. I'm exhausted.",
        grounded:
          "Yeah, that drains you fast. I've got to head into dinner soon, so text me later.",
        mixed:
          "I can stay on the phone all night if you need me to, don't worry about my plans.",
        reactive:
          "Well until you change something, it's going to keep happening.",
        insight:
          "Empathy and your own schedule can sit side by side cleanly.",
      },
      {
        incoming: "Fair, sorry for dumping that on you. Go enjoy dinner.",
        grounded: "No worries at all. Hope tomorrow's lighter for you.",
        mixed:
          "Oh you're never dumping on me! I feel bad leaving you right now.",
        reactive:
          "Thanks, I definitely need a break from hearing about it.",
        insight: "Holding your time kindly keeps the friendship sustainable.",
      },
    ],
    closingReply: "Thanks, talk soon.",
  },
  {
    id: "argument-spiraling-text",
    title: "Pausing the Spiral",
    dimension: "deescalation",
    dimensionLabel: "De-escalation",
    hook: "A back-and-forth with your partner is turning sharp over text.",
    turns: [
      {
        incoming:
          "You NEVER listen when I bring this up, you just twist my words.",
        grounded:
          "This is getting heated over text and I don't want to talk past you. Let's pause and talk tonight.",
        mixed:
          "I'm not twisting anything! I'm literally just trying to explain my side here!",
        reactive:
          "Here we go again with the always and never stuff.",
        insight:
          "Switching out of rapid-fire texting cools the spiral before it digs deeper.",
      },
      {
        incoming: "Fine, I'm just sick of feeling brushed off.",
        grounded:
          "I don't want you feeling brushed off. I'll be home at six and we can talk it through properly.",
        mixed:
          "I promise I'm not brushing you off, I love you so much, please don't be mad!",
        reactive:
          "Maybe stop sending caps-lock texts if you want a real conversation.",
        insight:
          "Give one calm anchor instead of fighting over who started the tone.",
      },
      {
        incoming:
          "Okay. Six works, I'm going to step away from my phone too.",
        grounded: "Sounds good. See you at six.",
        mixed:
          "Thank you, sorry for my part, I really want us to be okay tonight.",
        reactive: "Good idea, we both know how you get.",
        insight:
          "Short agreement protects the pause until you're face to face.",
      },
    ],
    closingReply: "See you then.",
  },
  {
    id: "family-group-chat-heat",
    title: "Family Chat Friction",
    dimension: "deescalation",
    dimensionLabel: "De-escalation",
    hook: "Your sibling calls you out in the family chat over holiday plans.",
    turns: [
      {
        incoming:
          "Wild how you always get to skip hosting while everyone else scrambles.",
        grounded:
          "Let's take this off the group chat. I'll text you directly so we can sort it out.",
        mixed:
          "That's not fair, I literally brought three dishes last year and helped clean up!",
        reactive:
          "Maybe if you didn't control every holiday, someone else could actually host.",
        insight:
          "Pulling a heated jab out of a group thread kills the audience effect.",
      },
      {
        incoming:
          "Whatever, I'm just tired of carrying everything every year.",
        grounded:
          "I hear that it feels like a lot on you. What would actually take some weight off this year?",
        mixed:
          "We all appreciate you so much, you do the absolute best job hosting!",
        reactive:
          "Nobody forced you to volunteer to host in the first place.",
        insight:
          "Asking one concrete question turns venting into something solvable.",
      },
      {
        incoming:
          "Honestly just someone else taking groceries and drinks would help.",
        grounded:
          "Done, I'll handle all groceries and drinks this year. Send me the list when you're ready.",
        mixed:
          "I can do that and also help set up and clean up if you want!",
        reactive:
          "You could have just asked for that instead of blasting me in the chat.",
        insight:
          "Solving the real issue calmly ends the flare-up for good.",
      },
    ],
    closingReply: "Okay, thanks. I'll send the list Friday.",
  },
  {
    id: "unfair-assumption-midfight",
    title: "Wrong Assumption",
    dimension: "deescalation",
    dimensionLabel: "De-escalation",
    hook: "A friend assumes you excluded them from weekend plans on purpose.",
    turns: [
      {
        incoming:
          "Saw photos from Saturday. Didn't realize I wasn't invited anymore.",
        grounded:
          "It wasn't a snub. It was a last-minute hangout with Sam's coworkers, not a group thing.",
        mixed:
          "Oh no I feel terrible!! I totally would have invited you if I thought you wanted to come!",
        reactive:
          "Not every single hangout has to be a huge group invite, relax.",
        insight:
          "Clear facts calm hurt feelings faster than defensiveness or groveling.",
      },
      {
        incoming:
          "Oh. Still stung seeing it pop up on my feed though.",
        grounded:
          "I get why that felt weird to see out of nowhere. We haven't hung out in a minute.",
        mixed:
          "I'm so sorry I made you feel left out, I'll never post without telling you first!",
        reactive:
          "Well maybe don't jump to conclusions before asking me.",
        insight:
          "Naming the sting plainly defuses pride without claiming guilt you don't owe.",
      },
      {
        incoming:
          "Yeah, I probably reacted fast. Just miss hanging out.",
        grounded: "Same here. Free to grab lunch sometime this week?",
        mixed:
          "No, you had every right to be upset! I'm free whenever you want!",
        reactive: "Yeah, good to know you realized that.",
        insight:
          "Stepping forward with an easy plan rebuilds closeness naturally.",
      },
    ],
    closingReply: "Friday works for me if you're free.",
  },
  {
    id: "after-snappy-friend-text",
    title: "Morning After Tension",
    dimension: "repair",
    dimensionLabel: "Repair",
    hook: "You snapped at a close friend yesterday and the chat went quiet.",
    turns: [
      {
        incoming: "Hey, just saw your message from yesterday.",
        grounded:
          "Hey, I reread what I sent and I was way too sharp. I was stressed and took it out on you. Sorry.",
        mixed:
          "Hey!! Hope you're having a good day, totally didn't mean anything weird yesterday haha.",
        reactive:
          "Yeah well I was having a rough day and you weren't helping.",
        insight:
          "Naming what went wrong first clears the air without waiting for them to bring it up.",
      },
      {
        incoming:
          "Yeah it honestly stung a bit. I wasn't sure if you were mad at me.",
        grounded:
          "Not mad at you at all. You didn't deserve that tone from me.",
        mixed:
          "Oh no please don't think that, I'm literally obsessed with our friendship!",
        reactive:
          "I feel like you're overreacting a little, it was one text.",
        insight:
          "Keep the reassurance simple and directly tied to their concern.",
      },
      {
        incoming:
          "Appreciate you saying that. Everything okay on your end?",
        grounded:
          "Much better today, thanks for asking. Free to grab coffee later this week?",
        mixed:
          "Everything's fine, sorry again for ruining the vibe yesterday!",
        reactive: "Yeah fine, just glad we can finally move on.",
        insight:
          "A normal invite signals you're steady and ready to reconnect.",
      },
    ],
    closingReply: "Yeah, Thursday works if you're around.",
  },
  {
    id: "awkward-silence-partner",
    title: "Breaking the Quiet",
    dimension: "repair",
    dimensionLabel: "Repair",
    hook: "You and your partner went to bed frustrated after a minor disagreement.",
    turns: [
      {
        incoming: "Hey, heading into my first meeting.",
        grounded:
          "Good luck with the meeting. I hate going to bed frustrated - can we reset tonight?",
        mixed:
          "Have a great day! Love you so much! Are you still mad at me?",
        reactive:
          "Okay, let me know when you actually feel like talking about last night.",
        insight:
          "Warmth plus a low-pressure reset invite lowers the wall without ambushing them.",
      },
      {
        incoming:
          "Yeah I hated how last night ended too. Definitely want to reset.",
        grounded:
          "Glad we're on the same page. I'll pick up Thai on the way home.",
        mixed:
          "Okay thank god, I couldn't sleep all night thinking about it.",
        reactive:
          "Good, because I definitely wasn't the only one at fault.",
        insight:
          "Small, tangible warmth makes the evening repair feel easy.",
      },
      {
        incoming: "Thai sounds good. Thanks for reaching out first.",
        grounded: "Always. Have a good rest of your day.",
        mixed:
          "You know I'd do anything for us, sorry again about last night!",
        reactive: "Yeah well someone had to be the mature one.",
        insight: "Let a clean repair stay light instead of keeping score.",
      },
    ],
    closingReply: "You too, see you tonight.",
  },
  {
    id: "repair-cancelled-last-minute",
    title: "After the Cancel",
    dimension: "repair",
    dimensionLabel: "Repair",
    hook: "A friend canceled last minute last week and now checks back in.",
    turns: [
      {
        incoming:
          "Hey, still feeling bad about bailing on Friday. Hope you're not mad.",
        grounded:
          "Not mad, though I was bummed since I'd been looking forward to it. Glad you're feeling better.",
        mixed:
          "Oh stop it, I wasn't even slightly bummed! Don't even think about it!",
        reactive:
          "Honestly it was pretty annoying since you waited until an hour before.",
        insight:
          "Honesty without punishment lets both people clear the air cleanly.",
      },
      {
        incoming:
          "Totally fair, I know it was last minute. Really want to make it up to you.",
        grounded:
          "I appreciate that. Let's put something solid on the calendar for next weekend.",
        mixed:
          "You don't owe me anything at all, just whenever works for you!",
        reactive: "Sure, if you actually keep the plan this time.",
        insight:
          "Accepting the repair with a concrete next step rebuilds momentum.",
      },
      {
        incoming: "Saturday afternoon? First round is on me.",
        grounded: "Saturday afternoon works. Looking forward to it.",
        mixed:
          "No no we can split it, I'm just happy we're hanging out!",
        reactive: "Deal, I'll believe it when you're actually there.",
        insight: "Close warmly and let the next hangout do the rest.",
      },
    ],
    closingReply: "Awesome, putting it in my calendar now.",
  },
];
