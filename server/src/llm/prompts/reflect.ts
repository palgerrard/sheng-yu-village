import type { Agent } from '@sheng-yu-village/shared';

// ==================== 反思 Prompt 构建器 ====================

interface ReflectionPromptParams {
  agent: Agent;
  todayActions: Array<{ time: string; action: string; result: string }>;
  todayDialogues: Array<{ speaker: string; content: string; emotion: string }>;
}

/**
 * 构建 Agent 每日反思 Prompt
 * 在每个游戏日结束时触发，用于生成日记和更新关系印象
 */
export function buildReflectionPrompt(params: ReflectionPromptParams): {
  system: string;
  user: string;
} {
  const { agent, todayActions, todayDialogues } = params;

  const system = `你是${agent.name}，${agent.age}岁的${agent.gender === 'male' ? '男子' : '女子'}。
身份：${agent.role}
性格：${agent.personality}
${agent.catchphrase ? `口头禅：${agent.catchphrase}` : ''}
背景：${agent.backstory}

现在是夜晚，一天的忙碌结束了。你需要回顾今天发生的一切，在心中默默总结。

【输出规则】
你必须输出一个 JSON 对象，格式如下：
{
  "summary": "<今日总结，一段话，用第一人称，用中文，描述你今天整体过得怎样>",
  "importantEvents": [
    { "event": "<最重要的事1，简短描述>", "importance": <重要性评分 1-10> },
    { "event": "<最重要的事2，简短描述>", "importance": <重要性评分 1-10> },
    { "event": "<最重要的事3，简短描述>", "importance": <重要性评分 1-10> }
  ],
  "relationshipUpdates": [
    {
      "targetName": "<人物名>",
      "trustChange": <信任度变化 -10 到 +10>,
      "reason": "<为什么改变了看法>"
    }
  ]
}

重要规则：
1. summary 用第一人称写，像日记一样，体现你的性格。比如活泼的人会写得轻松愉快，严肃的人会写得认真。
2. importantEvents 必须恰好 3 条，按重要性从高到低排列。importance 是 1-10 的整数。
3. relationshipUpdates 是可选的数组。如果你今天和某人互动后改变了对TA的看法，才添加条目。没有变化则为空数组 []。
4. trustChange 范围 -10 到 +10，正数表示好感增加，负数表示好感降低。
5. 如果某件事让你特别开心/难过/生气，在 summary 中体现你的情感。`;

  const user = buildReflectionUserPrompt(agent, todayActions, todayDialogues);

  return { system, user };
}

/**
 * 构建 User Prompt - 格式化今天的行动和对话记录
 */
function buildReflectionUserPrompt(
  agent: Agent,
  todayActions: Array<{ time: string; action: string; result: string }>,
  todayDialogues: Array<{ speaker: string; content: string; emotion: string }>,
): string {
  const parts: string[] = [];

  parts.push(`【${agent.name}的今日回顾】`);
  parts.push('');

  // 今天的行动
  if (todayActions.length > 0) {
    parts.push(`今天你做了 ${todayActions.length} 件事：`);
    for (const action of todayActions) {
      parts.push(`- ${action.time}：${action.action}（${action.result}）`);
    }
  } else {
    parts.push('今天你好像什么都没做，就这样过了一天。');
  }

  parts.push('');

  // 今天的对话
  if (todayDialogues.length > 0) {
    parts.push(`今天你有 ${todayDialogues.length} 段对话：`);
    for (const dialogue of todayDialogues) {
      parts.push(`- ${dialogue.speaker}（${dialogue.emotion}）："${dialogue.content}"`);
    }
  } else {
    parts.push('今天你没有和任何人说过话。');
  }

  parts.push('');
  parts.push('请根据以上信息，写出你今天的反思。输出一个 JSON 对象。');

  return parts.join('\n');
}
