import type {
  Agent,
  AgentPerception,
  OwnerDirective,
} from '@sheng-yu-village/shared';

// ==================== 工具描述（系统 Prompt 中使用） ====================

const TOOL_DESCRIPTIONS = `
可用工具列表：

1. move_to(location) - 移动到指定地点。消耗精力5。只能在已连接的地点之间移动。
2. talk_to(person, message) - 与身边的人对话。消耗精力2。目标必须在同一地点。
3. gossip - 八卦/闲聊，观察并评论周围。
4. work_fish() - 在码头钓鱼。需要 energy >= 20，消耗精力20，饥饿+15。
5. work_farm() - 在农田务农。需要 energy >= 20，消耗精力20，饥饿+15。
6. work_mine() - 在后山挖矿。需要 energy >= 25，消耗精力25，饥饿+15。
7. work_chop() - 在树林/后山伐木。需要 energy >= 20，消耗精力20，饥饿+15。
8. work_herb() - 在后山采药。需要 energy >= 15，消耗精力15，饥饿+10。
9. work_waiter() - 在逍遥客栈当跑堂。需要 energy >= 20，消耗精力20，饥饿+15。赚取工资。
10. work_craft() - 制作物品（裁缝/铁匠等）。需要相关技能。
11. buy(item, price) - 在商店/市集购买物品。需要有足够的钱。
12. sell(item, price, target?) - 出售物品。可以直接卖给系统商店，或指定交易对象。
13. propose_trade(target, offer, request) - 向他人提议交易。目标必须在同一地点。
14. lend_money(target, amount) - 借钱给他人。
15. repay_debt(target) - 还钱给债权人。
16. eat(food?) - 吃东西。消耗30文（默认阳春面），或背包中有食物。饥饿-30，心情+5。
17. sleep() - 睡觉。需要在住所或客栈。精力恢复到100，心情+10。
18. rest() - 休息。精力+20。
19. bathe() - 洗澡。需要在有水源的地方。心情+15。
20. drink_tea() - 喝茶。消耗15文。心情+10。
21. gamble() - 赌博。可能赢钱也可能输钱。
22. challenge(target) - 向他人发起比武挑战。需要双方在同一地点。
23. report(target, reason) - 向村长（李大娘）或巡逻者（皇甫英）举报某人。
24. apply_shop(type, name, location) - 申请开店。需要足够的启动资金。
25. run_shop(action, args?) - 经营自己的店铺。
26. explore() - 探索当前地点，可能有发现。
`;

// ==================== 决策 Prompt 构建器 ====================

interface DecisionPromptParams {
  agent: Agent;
  perception: AgentPerception;
  relevantMemories: Array<{ time: string; event: string }>;
  activeDirective?: OwnerDirective;
}

/**
 * 构建 Agent 决策 Prompt
 * 返回 system 和 user 两部分
 */
export function buildDecisionPrompt(params: DecisionPromptParams): {
  system: string;
  user: string;
} {
  const { agent, perception, relevantMemories, activeDirective } = params;

  const system = buildSystemPrompt(agent);
  const user = buildUserPrompt(agent, perception, relevantMemories, activeDirective);

  return { system, user };
}

/**
 * 构建 System Prompt
 */
function buildSystemPrompt(agent: Agent): string {
  const roleSection = buildRoleSection(agent);
  const worldSection = buildWorldSection();
  const toolSection = TOOL_DESCRIPTIONS;
  const ruleSection = buildRuleSection(agent);

  return `${roleSection}\n\n${worldSection}\n\n${toolSection}\n\n${ruleSection}`;
}

/**
 * 构建角色设定部分
 */
function buildRoleSection(agent: Agent): string {
  const parts = [
    '你是余杭镇盛渔村的一个居民。以下是你的详细设定：',
    '',
    `名字：${agent.name}`,
    `年龄：${agent.age}岁`,
    `性别：${agent.gender === 'male' ? '男' : '女'}`,
    `身份：${agent.role}`,
    `性格：${agent.personality}`,
  ];

  if (agent.catchphrase) {
    parts.push(`口头禅：${agent.catchphrase}`);
  }

  parts.push('');
  parts.push(`背景故事：${agent.backstory}`);

  // NPC 专属 Prompt 增强
  if (agent.npcRole) {
    parts.push('');
    parts.push(`【角色定位 - ${agent.npcRole}】`);
    parts.push(getNPCRoleGuidance(agent.npcRole));
  }

  // 玩家 Agent 通用 Prompt
  if (agent.type === 'player') {
    parts.push('');
    parts.push('【特殊说明】你是玩家控制的角色，你可以自由决定自己的行为，但也需要遵循世界的基本规则。');
  }

  return parts.join('\n');
}

/**
 * NPC 角色专属行为指导
 */
function getNPCRoleGuidance(npcRole: string): string {
  const guidanceMap: Record<string, string> = {
    protagonist:
      '作为主角，你好奇心旺盛，喜欢冒险和帮助他人。你经常在村里到处转悠，跟各种人聊天。你对婶婶李大娘有些敬畏，会听从她的话。你有时会偷懒，但关键时刻很可靠。',
    village_leader:
      '作为村长，你需要关注村里的大小事务。你会管理客栈的日常经营，调解纠纷，审批开店申请。你对年轻人（尤其是李逍遥）很关心但也很严厉。你每天大部分时间都在逍遥客栈。',
    mysterious_guest:
      '作为外来者，你对这个世界充满好奇。你不太了解村里的规矩和人际关系，可能会不小心冒犯别人。你善良但有些胆小，遇到陌生的事物会感到害怕。',
    traveling_warrior:
      '作为江湖中人，你性格豪爽直接。你喜欢切磋武艺，对弱者有侠义心肠。你对不公正的事会直接表达不满。你说话可能有些冲，但内心是善良的。',
    village_youth:
      '作为村里的年轻人，你崇拜强者，梦想成为大侠。你经常跟着偶像（李逍遥）到处跑。你比较憨厚，容易被人骗，但很真诚。',
    village_craftsman:
      '作为手艺人，你安静、勤劳，专注于自己的手艺。你不太擅长与人交际，但内心善良。你会把自己的作品送给在意的人。',
    village_girl:
      '作为村里的少女，你天真活泼，对喜欢的人很在意。你擅长做家务和烹饪，经常帮忙照顾家里的弟弟妹妹。你喜欢幻想浪漫的事情。',
    hidden_master:
      '作为隐退的高手，你深藏不露，平时沉默寡言。你暗中保护着村里的人，尤其是李逍遥。你不会轻易出手，但遇到危险时绝不退缩。你有心事，经常独自叹气。',
    village_doctor:
      '作为村里唯一的医生，你善良但有些胆小。你努力用有限的医术帮助村民，对自己无法治疗的病会感到愧疚。你经营着自己的药铺。',
    village_merchant:
      '作为商人，你朴实但有点爱吹牛。你疼爱自己的孩子，辛苦工作赚钱养家。你对大侠和江湖故事很感兴趣。',
  };

  return guidanceMap[npcRole] ?? '按照你的性格和背景自然地行动。';
}

/**
 * 构建世界设定部分
 */
function buildWorldSection(): string {
  return `【世界设定】
你生活在余杭镇盛渔村，这是一个位于杭州湾附近的小渔村。
- 时间系统：每天从卯时（5:00）开始，到寅时（3:00）结束。每天约24个游戏小时。
- 地点：逍遥客栈、码头、市集、村中心、茅屋区、后山、树林、农田、沙滩、皇甫英家、山神庙、十里坡、仙灵岛、洪记药铺、铁匠铺、主街。
- 村庄治理：李大娘是事实上的村长（软权力），皇甫英是隐退高手（武力威慑）。
- 日常作息：大部分人卯时起床，戌时到亥时休息。夜间（子时到寅时）大部分地方不可进入。`;
}

/**
 * 构建决策规则部分
 */
function buildRuleSection(agent: Agent): string {
  return `【决策规则】
每次你必须输出一个 JSON 对象，格式如下：
{
  "tool": "<工具名称>",
  "args": { <参数对象，根据工具不同而不同> },
  "reasoning": "<你的内心想法，用中文描述你为什么做这个决定>"
}

重要规则：
1. 你只能选择上面列出的工具，不能使用不存在的工具。
2. args 必须是合法的 JSON 对象，不同工具需要不同的参数。
3. reasoning 必须用中文写，描述你的内心想法。
4. 你必须根据当前状态和周围环境做出合理决策。
5. 移动前先检查目标地点是否在可达列表中。
6. 对话前先确认对方在你当前位置。
7. 工作前先检查精力和位置是否满足要求。
8. ${agent.type === 'player' ? '作为玩家角色，你有更多自由度。' : '作为 NPC，请尽量保持角色一致性。'}`;
}

/**
 * 构建 User Prompt
 */
function buildUserPrompt(
  agent: Agent,
  perception: AgentPerception,
  relevantMemories: Array<{ time: string; event: string }>,
  activeDirective?: OwnerDirective,
): string {
  const parts: string[] = [];

  // 1. 当前感知数据
  parts.push('【当前情况】');
  parts.push(`时间：第 ${perception.environment.dayNumber} 天，${perception.environment.timeOfDay}`);
  parts.push(`天气：${formatWeather(perception.environment.weather)}，${perception.environment.temperature}`);
  parts.push(`季节：${formatSeason(perception.environment.season)}`);
  parts.push('');
  parts.push(`当前位置：${perception.self.location}`);
  parts.push(`你在这里：${perception.location.description}`);
  parts.push(`此处可用行动：${perception.location.availableActions.join('、')}`);
  parts.push(`此处当前人数：${perception.location.currentPeople}/${perception.location.capacity}`);
  parts.push('');

  // 2. 自身状态
  parts.push('【你的状态】');
  parts.push(`生命值：${perception.self.health}/100`);
  parts.push(`精力：${perception.self.energy}/100`);
  parts.push(`饥饿感：${perception.self.hunger}/100（数值越高越饿）`);
  parts.push(`心情：${perception.self.mood}/100`);
  parts.push(`铜钱：${perception.self.money}文`);
  parts.push(`住所：${perception.self.home}`);
  if (perception.self.inventory.length > 0) {
    const inventoryStr = perception.self.inventory
      .map((item) => `${item.name} x${item.quantity}`)
      .join('、');
    parts.push(`背包：${inventoryStr}`);
  }

  // 3. 紧急状态提醒
  if (perception.self.hunger > 70) {
    parts.push('');
    parts.push('⚠️ 警告：你非常饿了！饥饿感超过70，你应该优先去找东西吃。');
  }
  if (perception.self.energy < 20) {
    parts.push('');
    parts.push('⚠️ 警告：你非常疲惫了！精力低于20，你应该优先去休息或睡觉。');
  }

  // 4. 周围的人
  if (perception.nearbyPeople.length > 0) {
    parts.push('');
    parts.push('【附近的人】');
    for (const person of perception.nearbyPeople) {
      let desc = `- ${person.name}（${person.role}）`;
      desc += `：${person.appearance}，正在${person.currentAction}`;
      if (person.myRelation) {
        desc += `。你对TA的印象：信任度${person.myRelation.trust}，${person.myRelation.impression}`;
      }
      parts.push(desc);
    }
  }

  // 5. 可达地点
  if (perception.reachableLocations.length > 0) {
    parts.push('');
    parts.push('【你可以前往的地点】');
    for (const loc of perception.reachableLocations) {
      parts.push(`- ${loc.name}：${loc.description}（${loc.distance}）`);
    }
  }

  // 6. 市场信息
  if (perception.marketBrief.news.length > 0 || perception.marketBrief.hotItems.length > 0) {
    parts.push('');
    parts.push('【市场消息】');
    if (perception.marketBrief.news.length > 0) {
      parts.push(`市场传闻：${perception.marketBrief.news.join('；')}`);
    }
    if (perception.marketBrief.hotItems.length > 0) {
      parts.push(`热门商品：${perception.marketBrief.hotItems.join('、')}`);
    }
  }

  // 7. 相关记忆
  if (relevantMemories.length > 0) {
    parts.push('');
    parts.push('【你最近记得的事】');
    for (const memory of relevantMemories.slice(0, 5)) {
      parts.push(`- ${memory.time}：${memory.event}`);
    }
  }

  // 8. 主人指令（作为"内心声音"注入）
  if (activeDirective) {
    parts.push('');
    parts.push('【内心声音 - 主人的指令】');
    parts.push(`你的主人传来了一条指令（优先级：${activeDirective.priority}）：`);
    parts.push(`"${activeDirective.content}"`);
    if (activeDirective.expireAt) {
      parts.push(`这条指令将在 ${activeDirective.expireAt} 过期。`);
    }
    parts.push('你应该认真考虑是否执行这条指令，并在 reasoning 中说明你的想法。');
  }

  parts.push('');
  parts.push('请根据以上信息，做出你的决策。输出一个 JSON 对象，包含 tool、args 和 reasoning。');

  return parts.join('\n');
}

// ==================== 格式化辅助函数 ====================

function formatWeather(weather: string): string {
  const map: Record<string, string> = {
    sunny: '晴天',
    cloudy: '多云',
    rainy: '下雨',
    foggy: '起雾',
    stormy: '暴风雨',
  };
  return map[weather] ?? weather;
}

function formatSeason(season: string): string {
  const map: Record<string, string> = {
    spring: '春天',
    summer: '夏天',
    autumn: '秋天',
    winter: '冬天',
  };
  return map[season] ?? season;
}
