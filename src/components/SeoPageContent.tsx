
import { useEffect } from 'react';
import type { NavView } from '../types';

interface SeoPage {
  path: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
  sections: { heading: string; text: string }[];
  faqs: { question: string; answer: string }[];
}

const SEO_PAGES: Partial<Record<NavView, SeoPage>> = {
  home: {
    path: '/',
    title: 'WorldsLanguages | AI Language Learning and Practice',
    description:
      'Explore AI-powered language learning with speaking, chat, pronunciation, grammar, vocabulary and interactive quizzes on WorldsLanguages.',
    heading: 'Explore Language Learning with WorldsLanguages',
    intro:
      'WorldsLanguages is an AI-powered language learning platform designed to help learners practise communication and develop language skills through interactive activities. Instead of focusing on memorising isolated words alone, learners can explore speaking, conversation, pronunciation, grammar, vocabulary and quizzes in one place. The platform brings several learning tools together so that users can choose an activity that matches their current goals.',
    sections: [
      {
        heading: 'A range of language practice tools',
        text:
          'Different learners need different kinds of practice. Some want to become more confident in everyday conversations, while others want to understand sentence structure, improve pronunciation or remember useful vocabulary. WorldsLanguages brings these learning areas together through separate practice sections. Users can move between activities and work on the skills they want to develop. AI-supported tools can provide explanations, examples and interactive practice, depending on the selected feature and available service.',
      },
      {
        heading: 'Learn through regular practice',
        text:
          'Language learning is a gradual process. Regular practice can help learners become more familiar with words, sentence patterns and common expressions. A useful routine may include a short conversation, reviewing vocabulary, studying a grammar point and completing a quiz. Learners can select a target language and use the available tools at a level that suits their experience. The goal is to make language practice organised, accessible and easier to continue.',
      },
      {
        heading: 'Choose the activity that matches your goal',
        text:
          'The Home section provides a starting point for exploring the platform. From here, learners can open AI Speaking, AI Chat, Pronunciation Coach, Grammar, Vocabulary and Quiz activities. Other sections provide progress information and account settings. Each learning tool has a different purpose, so users can choose the activity that best matches what they want to practise rather than following one fixed learning path.',
      },
    ],
    faqs: [
      {
        question: 'What can I practise on WorldsLanguages?',
        answer:
          'You can explore speaking, conversation, pronunciation, grammar, vocabulary and quiz activities through the available learning sections.',
      },
      {
        question: 'Can beginners use the platform?',
        answer:
          'The platform includes learning-level options. Choose a level that reflects your current experience and adjust it as your learning develops.',
      },
    ],
  },

  speaking: {
    path: '/ai-speaking/',
    title: 'AI Speaking Practice | WorldsLanguages',
    description:
      'Practise spoken language with an AI speaking partner, conversation prompts and supportive language feedback on WorldsLanguages.',
    heading: 'AI Speaking Practice for Language Learners',
    intro:
      'Speaking a new language can feel challenging when learners have limited opportunities to use it in conversation. The AI Speaking section on WorldsLanguages provides an interactive space to practise spoken communication. Learners can select their language settings and take part in guided conversations with an AI tutor. The activity is designed to help users practise expressing ideas, responding to prompts and becoming more familiar with spoken language.',
    sections: [
      {
        heading: 'Practise real communication',
        text:
          'Speaking practice is more than repeating individual words. It involves understanding a question, choosing suitable vocabulary, building a sentence and responding naturally. AI Speaking gives learners an opportunity to work through conversational turns in a practice environment. Depending on the selected settings and available voice services, learners can speak, listen and continue the conversation. Practice scenarios can also help introduce situations such as everyday activities, travel, social communication and work-related conversations.',
      },
      {
        heading: 'Use feedback to understand mistakes',
        text:
          'Making mistakes is a normal part of learning a language. When feedback is available, learners can review corrections and explanations to understand how a sentence may be improved. It can be useful to notice recurring grammar patterns, unfamiliar expressions or words that are difficult to pronounce. Rather than trying to remember every correction at once, learners can focus on one or two improvements during each practice session.',
      },
      {
        heading: 'Build a consistent speaking routine',
        text:
          'A short, regular speaking routine can make practice easier to maintain. Choose a familiar topic, answer a few questions and then try explaining the same idea in a different way. Learners can gradually move towards more detailed conversations as their confidence grows. AI Speaking is intended as a practice tool and can complement lessons, reading, listening and communication with other people. It does not replace the value of real-world language use.',
      },
    ],
    faqs: [
      {
        question: 'What is AI Speaking?',
        answer:
          'It is an interactive practice section where learners can practise spoken communication with an AI tutor.',
      },
      {
        question: 'What should I talk about?',
        answer:
          'Start with familiar subjects such as introductions, daily routines, hobbies or travel, then explore more challenging topics.',
      },
    ],
  },

  chat: {
    path: '/ai-chat/',
    title: 'AI Language Chat and Conversation Practice | WorldsLanguages',
    description:
      'Use AI language chat to practise conversations, explore vocabulary and understand grammar with interactive explanations.',
    heading: 'AI Language Chat and Conversation Practice',
    intro:
      'The AI Chat section on WorldsLanguages gives language learners a place to practise written conversations and explore language questions. Learners can use chat to express ideas, ask for explanations and work with sentences in their target language. Written conversation can be especially useful for people who want extra time to think about vocabulary, sentence structure and meaning before responding.',
    sections: [
      {
        heading: 'Practise writing through conversation',
        text:
          'Writing messages in a new language helps learners apply words and grammar in context. Instead of studying a vocabulary list on its own, a learner can use a word in a sentence and see how it works as part of a conversation. AI Chat can support practice with everyday topics, descriptions, questions and short explanations. Learners can begin with simple messages and gradually try longer responses as they become more comfortable.',
      },
      {
        heading: 'Explore corrections and explanations',
        text:
          'A sentence may communicate an idea while still containing grammar or word-choice errors. When correction features are available, learners can compare their original sentence with a suggested improvement and review the explanation. This can help them understand verb forms, word order, articles, prepositions and natural expressions. It is useful to read the explanation rather than copying a corrected sentence without understanding why it changed.',
      },
      {
        heading: 'Develop vocabulary in context',
        text:
          'Conversation is a practical way to meet new words and expressions. Learners can ask about meanings, request examples and explore alternative ways to express an idea. Reviewing new vocabulary in context can make it easier to understand when a word is appropriate. For effective practice, choose a topic, write a few messages, review unfamiliar expressions and then try using those expressions in a new sentence.',
      },
    ],
    faqs: [
      {
        question: 'How can AI Chat help language learning?',
        answer:
          'It provides a space to practise written communication, explore language questions and review available corrections.',
      },
      {
        question: 'Is chat practice useful for beginners?',
        answer:
          'Yes. Beginners can start with short sentences, familiar topics and simple questions before moving to longer conversations.',
      },
    ],
  },

  pronunciation: {
    path: '/pronunciation-coach/',
    title: 'Pronunciation Coach and Speech Practice | WorldsLanguages',
    description:
      'Explore pronunciation practice, spoken examples and feedback to improve clarity when learning another language.',
    heading: 'Pronunciation Coach for Clearer Speech',
    intro:
      'Pronunciation is an important part of spoken communication. Learners may know the meaning of a word but still find it difficult to produce its sounds clearly. The Pronunciation Coach on WorldsLanguages provides a dedicated place to practise words and sentences. It is designed to help learners pay attention to how language sounds, compare their attempts with available examples and identify areas that may need more practice.',
    sections: [
      {
        heading: 'Focus on sounds and complete words',
        text:
          'Pronunciation practice can begin with individual sounds and familiar words before moving to complete sentences. Learners can pay attention to syllables, stress, vowel sounds and consonant combinations. Some languages also use tones or sound distinctions that may not exist in a learner’s first language. Working with short examples can make these features easier to notice. Repeating a word thoughtfully is often more useful than repeating it quickly without listening.',
      },
      {
        heading: 'Practise sentences in context',
        text:
          'Individual words can sound different when they are used in connected speech. Sentence practice gives learners a chance to work on rhythm, pauses and the way sounds connect. Choose a short sentence, listen to the available example and try saying it at a comfortable pace. If feedback is provided, use it to identify a particular sound or part of the sentence that needs attention. Focus on clarity rather than trying to imitate an accent.',
      },
      {
        heading: 'Make pronunciation practice part of learning',
        text:
          'Pronunciation improves through listening, practice and useful feedback over time. A learner can combine this section with AI Speaking and AI Chat to use newly practised words in conversation. It can also help to keep a small list of difficult words and revisit them in later sessions. The Pronunciation Coach is a learning aid; results can vary depending on microphone quality, background noise, language support and the available speech technology.',
      },
    ],
    faqs: [
      {
        question: 'What can I practise with Pronunciation Coach?',
        answer:
          'You can practise selected words and sentences and review available pronunciation feedback.',
      },
      {
        question: 'Should I practise words or sentences first?',
        answer:
          'Start with words that are difficult for you, then use them in short sentences and everyday expressions.',
      },
    ],
  },

  grammar: {
    path: '/grammar-learning/',
    title: 'Grammar Learning and Practice | WorldsLanguages',
    description:
      'Study language grammar with structured topics, explanations and interactive practice on WorldsLanguages.',
    heading: 'Grammar Learning and Interactive Practice',
    intro:
      'Grammar helps learners understand how words work together to communicate meaning. It explains patterns such as sentence order, verb forms, tense, agreement and the use of different parts of speech. The Grammar section on WorldsLanguages is designed to give learners a dedicated place to explore grammar topics and practise applying them. Learners can work through topics at a suitable level and connect grammar study with speaking and writing activities.',
    sections: [
      {
        heading: 'Understand grammar in context',
        text:
          'Grammar rules are easier to understand when they are connected to examples. A lesson about verb tense, for example, can show how the same action is expressed when talking about the past, present or future. Sentence examples can help learners notice the relationship between words and understand why a particular form is used. When studying a topic, read the explanation, examine the examples and try creating a few original sentences of your own.',
      },
      {
        heading: 'Practise one topic at a time',
        text:
          'Trying to learn many grammar rules at once can make it difficult to remember the differences between them. A more organised approach is to choose one topic, review its explanation and complete the available exercises. After answering a question, take time to understand the reason behind the answer. If you make a mistake, identify the rule involved and try another example. Repeating this process can help turn grammar knowledge into a more useful communication skill.',
      },
      {
        heading: 'Connect grammar with communication',
        text:
          'Grammar is not only a subject to study in isolation. It supports clearer speaking, writing and reading. After practising a grammar topic, try using the same structure in an AI Chat conversation or an AI Speaking session. For example, after studying questions, write several questions about a familiar subject. This helps learners move from recognising a rule to using it when expressing their own ideas.',
      },
    ],
    faqs: [
      {
        question: 'What grammar topics can I study?',
        answer:
          'Available lessons cover the topics provided in the Grammar section, which can be explored according to your learning level.',
      },
      {
        question: 'How should I review a grammar mistake?',
        answer:
          'Read the explanation, identify the rule, and try writing or saying a new sentence that uses the same pattern.',
      },
    ],
  },

  vocabulary: {
    path: '/vocabulary-builder/',
    title: 'Vocabulary Builder and Word Practice | WorldsLanguages',
    description:
      'Build language vocabulary with word meanings, examples, saved words and interactive review activities.',
    heading: 'Vocabulary Builder for Everyday Language Learning',
    intro:
      'Vocabulary is essential for understanding messages and expressing ideas. Learning a word involves more than remembering its translation. It can also involve understanding pronunciation, spelling, grammatical use and the situations in which the word appears. The Vocabulary Builder on WorldsLanguages is designed to support word learning through vocabulary activities, examples and review features. Learners can explore words and revisit saved vocabulary as part of their regular study routine.',
    sections: [
      {
        heading: 'Learn words with useful examples',
        text:
          'A word becomes easier to understand when it is shown in a meaningful sentence. Examples can demonstrate how a word is used, which words commonly appear alongside it and whether it is suitable for a particular situation. Learners can pay attention to pronunciation and meaning while reading each example. It is also helpful to create a new sentence using the word, because this encourages active use rather than passive memorisation.',
      },
      {
        heading: 'Review and organise saved vocabulary',
        text:
          'New vocabulary can be difficult to remember if it is studied once and never revisited. Saving useful words gives learners a way to return to them later. Flashcards and review activities can help learners check whether they remember a word and its meaning. When reviewing a saved word, try recalling its meaning before looking at the answer. Then use it in a short sentence to connect memory with communication.',
      },
      {
        heading: 'Build a practical learning routine',
        text:
          'A useful vocabulary routine does not need to involve hundreds of words in one session. Choose a manageable group of words related to a topic such as food, travel, study or daily activities. Review their meanings and examples, then try using several of them in a conversation or short paragraph. Returning to earlier vocabulary over time can help strengthen recall and make it easier to use familiar words in new situations.',
      },
    ],
    faqs: [
      {
        question: 'How can I remember new vocabulary?',
        answer:
          'Review words regularly, read their example sentences and try using each word in a sentence of your own.',
      },
      {
        question: 'Why are example sentences useful?',
        answer:
          'They show how a word is used in context, helping learners understand meaning and common sentence patterns.',
      },
    ],
  },

  quiz: {
    path: '/language-quizzes/',
    title: 'Language Learning Quizzes and Tests | WorldsLanguages',
    description:
      'Check your language knowledge with interactive quizzes covering vocabulary, grammar and other learning topics.',
    heading: 'Interactive Language Learning Quizzes',
    intro:
      'Quizzes give learners an opportunity to check what they understand and identify topics that may need further study. The Quiz section on WorldsLanguages provides interactive language practice that can help users review vocabulary, grammar and other learning areas. Answering questions encourages learners to recall information rather than only reading explanations. Reviewing the result is an important part of the process because it can show where additional practice may be useful.',
    sections: [
      {
        heading: 'Check what you have learned',
        text:
          'A quiz can be used after a lesson or as a short review activity. Questions may ask learners to select an answer, complete a sentence or recognise a correct language form, depending on the quiz that is available. Try answering each question carefully and think about the reason for your choice. The aim is not simply to finish quickly. It is to understand which language concepts you can already use and which ones need more attention.',
      },
      {
        heading: 'Learn from incorrect answers',
        text:
          'An incorrect answer can provide useful information about a learning gap. It may show that a vocabulary meaning is unclear, a grammar rule has been confused or a sentence pattern needs more practice. When explanations are available, read them and compare the correct answer with your original choice. Then revisit the relevant Grammar or Vocabulary section and try another example. This turns a quiz into a learning activity rather than just a score.',
      },
      {
        heading: 'Use quizzes as part of a wider routine',
        text:
          'Quizzes work best when combined with other forms of language practice. A learner might study a grammar topic, review related vocabulary and then complete a quiz to check understanding. The same words and structures can later be used in AI Chat or AI Speaking. Repeating this cycle can help connect recognition, memory and communication. Choose a difficulty level that gives you a useful challenge without making practice confusing.',
      },
    ],
    faqs: [
      {
        question: 'What is the purpose of language quizzes?',
        answer:
          'Quizzes help learners review material, check understanding and identify topics that may need more practice.',
      },
      {
        question: 'What should I do after a quiz?',
        answer:
          'Review the answers and explanations, then revisit the topics where you had difficulty.',
      },
    ],
  },

  'global-chat': {
    path: '/global-live-call/',
    title: 'Global Live Call for Language Learners | WorldsLanguages',
    description:
      'Explore Global Live Call on WorldsLanguages for language learner communication, group rooms and live practice features.',
    heading: 'Global Live Call and Language Community Practice',
    intro:
      'Communication with other people can help learners understand how a language is used in different situations. Global Live Call on WorldsLanguages is a community-oriented section that brings together live communication features for language learners. Depending on account access and available connections, users can explore rooms and communication options designed for interaction with other participants. This section complements individual study tools such as AI Speaking, AI Chat, Grammar and Vocabulary.',
    sections: [
      {
        heading: 'Explore live communication spaces',
        text:
          'Live communication gives learners a chance to practise responding to another person in real time. Group rooms and available calling features can provide a setting for conversation, listening and sharing ideas. Participants may discuss familiar topics, ask questions and practise expressing their thoughts. A simple topic can make a conversation easier to begin, especially for learners who are still developing confidence. The available rooms and features may depend on account status and service availability.',
      },
      {
        heading: 'Communicate respectfully and safely',
        text:
          'A positive learning community depends on respectful communication. Participants should avoid sharing private information, passwords, home addresses or other sensitive details in conversations. Use the platform’s available safety and reporting options when needed, and follow the room rules. Learners should remember that online participants are people they may not know personally. Keep conversations focused on language practice and use appropriate care when communicating with others.',
      },
      {
        heading: 'Combine community practice with individual learning',
        text:
          'Live communication can be more useful when learners prepare beforehand. Review a few words, choose a topic and think of questions to ask. After a session, note expressions that were unfamiliar and review them in the Vocabulary section. You can also practise difficult sentences with AI Speaking or Pronunciation Coach. Global Live Call is one part of a broader learning routine and works alongside individual practice rather than replacing it.',
      },
    ],
    faqs: [
      {
        question: 'What is Global Live Call?',
        answer:
          'It is the platform section for available live communication features and language learner rooms.',
      },
      {
        question: 'Should I share personal information in a room?',
        answer:
          'No. Keep private information confidential and use the available safety features if you have a concern.',
      },
    ],
  },
};

function updateMeta(selector: string, attribute: 'name' | 'property', key: string, content: string) {
  let element = document.querySelector<HTMLMetaElement>(selector);

  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }

  element.content = content;
}

export function SeoPageContent({ view }: { view: NavView }) {
  const page = SEO_PAGES[view];

  useEffect(() => {
    if (!page) return;

    const canonicalUrl = `https://worldslanguages.dpdns.org${page.path}`;

    document.title = page.title;

    updateMeta('meta[name="description"]', 'name', 'description', page.description);
    updateMeta('meta[property="og:title"]', 'property', 'og:title', page.title);
    updateMeta('meta[property="og:description"]', 'property', 'og:description', page.description);
    updateMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    updateMeta('meta[name="twitter:title"]', 'name', 'twitter:title', page.title);
    updateMeta('meta[name="twitter:description"]', 'name', 'twitter:description', page.description);

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;
  }, [page]);

  if (!page) return null;

  return (
    <section
      aria-labelledby="seo-page-heading"
      className="mx-auto mt-8 max-w-5xl space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 dark:border-slate-800 dark:bg-[#111827]"
    >
      <div className="space-y-3">
        <h2
          id="seo-page-heading"
          className="font-display text-xl font-semibold text-slate-900 dark:text-white"
        >
          {page.heading}
        </h2>
        <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">
          {page.intro}
        </p>
      </div>

      {page.sections.map((section) => (
        <article key={section.heading} className="space-y-2">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {section.heading}
          </h3>
          <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">
            {section.text}
          </p>
        </article>
      ))}

      <div className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-700">
        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Frequently Asked Questions
        </h3>
        {page.faqs.map((faq) => (
          <article key={faq.question} className="space-y-1">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              {faq.question}
            </h4>
            <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">
              {faq.answer}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
