import type {
  Agent,
  AgentDialogue,
  Relationship,
} from '@sheng-yu-village/shared';

// ==================== 对话生成 Prompt 构建器 ====================

interface SpeakerPromptParams {
  speaker: Agent;
  listener: Agent;
  relationship: Relationship;
  context: {
    location: string;
    whoElseIsHere: string[];
    recentDialogue?: string;
  };
}

interface ResponderPromptParams {
  speaker: Agent;
  listener: Agent;
  relationship: Relationship;
  dialogue: AgentDialogue;
  context: {
    location: string;
    whoElseIsHere: string[];
  };
}

/**
 * 构建说话人 Prompt - 用于生成对话内容 + 意图标注 + 情绪
 */
export function buildSpeakerPrompt(params: SpeakerPromptParams): {
  system: string;
  user: string;
} {
  const { speaker, listener, relationship, context } = params;

  const system = `你是${speaker.name}，${speaker.age}岁的${speaker.gender === 'male' ? '男子' : '女子'}。
身份：${speaker.role}
性格：${speaker.personality}
${speaker.catchphrase ? `口头禅：${speaker.catchphrase}` : ''}
背景：${speaker.backstory}

你现在要和${listener.name}对话。
你对${listener.name}的关系：${formatRelationshipType(relationship.type)}，信任度：${relationship.trust}。
${relationship.impression ? `你对TA的印象：${relationship.impression}` : ''}
${relationship.interactions > 0 ? `你们之前互动过 ${relationship.interactions} 次，上次互动在 ${relationship.lastInteraction}。` : '你们之前没有互动过，这是第一次。'}

你正在${context.location}。
${context.whoElseIsHere.length > 0 ? `附近还有其他人在：${context.whoElseIsHere.join('、')}。` : '周围没有其他人。'}
${context.recentDialogue ? `最近的对话记录：\n${context.recentDialogue}` : ''}

【输出规则】
你必须输出一个 JSON 对象，格式如下：
{
  "content": "<你说的具体话语，用中文，符合你的性格和口头习惯>",
  "intent": {
    "type": "<意图类型>",
    <其他字段根据意图类型不同而不同>
  },
  "emotion": "<你的当前情绪，如：开心、平静、生气、害羞、悲伤、好奇、紧张、兴奋等>"
}

意图类型 (intent.type) 及其额外字段：
- greet：打招呼，无额外字段
- chat：闲聊，需要 topic 字段（话题，如"天气"、"武艺"）
- propose_trade：提议交易，需要 item（物品名）和 price（价格）字段
- accept_trade：接受交易，无额外字段
- reject_trade：拒绝交易，需要 reason（拒绝原因）
- ask_favor：请求帮忙，需要 description（描述）
- promise：承诺，需要 description（承诺内容）
- threat：威胁，需要 description（威胁内容）
- gossip：八卦，需要 target（八卦对象名）和 content（八卦内容）
- invite_cooperation：邀请合作，需要 plan（计划描述）
- report：举报，需要 target（举报对象名）和 accusation（举报内容）
- flirt：调情，无额外字段
- apologize：道歉，无额外字段
- challenge：挑战，无额外字段
- persuade：劝说，需要 goal（劝说的目标）
- farewell：告别，无额外字段

重要规则：
1. 对话内容必须符合你的性格和背景设定。
2. 对话要用古风/仙侠风格的语言，但不要太文言文，保持自然。
3. 情绪要和对话内容一致。
4. 意图要准确反映你说话的目的。
5. 你可以用口头禅，但不要每句话都用。
6. 内容要自然、有生活气息。`;

  const user = `你和${listener.name}在${context.location}相遇，你现在要对TA说话。
请根据你的性格、你们的关系和当前情况，说出你想说的话。
输出一个 JSON 对象，包含 content（对话内容）、intent（意图）和 emotion（情绪）。`;

  return { system, user };
}

/**
 * 构建回应人 Prompt - 根据说话人的消息和关系生成回应
 */
export function buildResponderPrompt(params: ResponderPromptParams): {
  system: string;
  user: string;
} {
  const { speaker, listener, relationship, dialogue, context } = params;

  const system = `你是${listener.name}，${listener.age}岁的${listener.gender === 'male' ? '男子' : '女子'}。
身份：${listener.role}
性格：${listener.personality}
${listener.catchphrase ? `口头禅：${listener.catchphrase}` : ''}
背景：${listener.backstory}

你正在${context.location}。
${context.whoElseIsHere.length > 0 ? `附近还有其他人在：${context.whoElseIsHere.join('、')}。` : '周围没有其他人。'}

${speaker.name}刚刚对你说了话。
你和${speaker.name}的关系：${formatRelationshipType(relationship.type)}，信任度：${relationship.trust}。
${relationship.impression ? `你对TA的印象：${relationship.impression}` : ''}
${relationship.interactions > 0 ? `你们之前互动过 ${relationship.interactions} 次。` : '这是你们第一次互动。'}

【输出规则】
你必须输出一个 JSON 对象，格式如下：
{
  "content": "<你的回应内容，用中文，符合你的性格>",
  "intent": {
    "type": "<意图类型>",
    <其他字段根据意图类型不同而不同>
  },
  "emotion": "<你的当前情绪>"
}

意图类型与说话人相同：
greet, chat(需topic), accept_trade, reject_trade(需reason), ask_favor(需description),
promise(需description), threat(需description), gossip(需target+content),
invite_cooperation(需plan), report(需target+accusation), flirt, apologize,
challenge, persuade(需goal), farewell

重要规则：
1. 回应要自然，根据对方说的话和你们的关系做出合理反应。
2. 如果对方很友好而你也信任对方，可以热情回应。
3. 如果对方是陌生人，保持警惕但有礼貌。
4. 如果对方的提议不合理，要拒绝并说明原因。
5. 如果对方威胁你，根据你的性格选择应对（反击、退缩、或巧妙化解）。
6. 对话用古风/仙侠风格，保持自然。`;

  const user = `${speaker.name}对你说："${dialogue.content}"
（${speaker.name}的意图：${formatDialogueIntent(dialogue.intent)}，情绪：${dialogue.metadata.emotion}）

请做出你的回应。
输出一个 JSON 对象，包含 content（回应内容）、intent（意图）和 emotion（情绪）。`;

  return { system, user };
}

// ==================== 格式化辅助函数 ====================

function formatRelationshipType(type: string): string {
  const map: Record<string, string> = {
    stranger: '陌生人',
    acquaintance: '认识的人',
    friend: '朋友',
    closeFriend: '好朋友',
    bestFriend: '挚友',
    lover: '恋人',
    spouse: '伴侣',
    master: '主人/师父',
    servant: '仆人/徒弟',
    enemy: '敌人',
  };
  return map[type] ?? type;
}

function formatDialogueIntent(intent: AgentDialogue['intent']): string {
  const typeMap: Record<string, string> = {
    greet: '打招呼',
    chat: '闲聊',
    propose_trade: '提议交易',
    accept_trade: '接受交易',
    reject_trade: '拒绝交易',
    ask_favor: '请求帮忙',
    promise: '承诺',
    threat: '威胁',
    gossip: '八卦',
    invite_cooperation: '邀请合作',
    report: '举报',
    flirt: '调情',
    apologize: '道歉',
    challenge: '挑战',
    persuade: '劝说',
    farewell: '告别',
  };

  const typeName = typeMap[intent.type] ?? intent.type;
  const details = Object.entries(intent)
    .filter(([key]) => key !== 'type')
    .map(([key, value]) => `${key}=${value}`)
    .join('，');

  return details ? `${typeName}（${details}）` : typeName;
}
