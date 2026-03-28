import type { AgentDialogue, DialogueIntent, Relationship } from '@sheng-yu-village/shared';
import { llmClient } from '../llm/LLMClient';
import { buildSpeakerPrompt, buildResponderPrompt } from '../llm/prompts/dialogue';
import { logger } from '../utils/logger';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Database = any;

export interface DialogueResult {
  speakerDialogue: AgentDialogue;
  listenerDialogue?: AgentDialogue;
  relationshipChanges: Array<{ agentId: string; targetId: string; change: number; reason: string }>;
}

export class DialogueEngine {
  private db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  /**
   * 发起一段对话：说话人说话，听话人回应。
   * 如果意图是交易类，需要双方同意才执行。
   */
  async initiateDialogue(params: {
    speakerId: string;
    listenerId: string;
    context: {
      location: string;
      whoElseIsHere: string[];
      recentDialogue?: string;
    };
  }): Promise<DialogueResult> {
    const { speakerId, listenerId, context } = params;
    const relationshipChanges: Array<{ agentId: string; targetId: string; change: number; reason: string }> = [];

    try {
      // 1. 获取双方数据
      const speaker = this.getAgent(speakerId);
      const listener = this.getAgent(listenerId);
      if (!speaker || !listener) {
        throw new Error('Agent 不存在');
      }

      const relationship = this.getRelationship(speakerId, listenerId);

      // 2. 构建说话人 Prompt 并调用 LLM
      const speakerPrompt = buildSpeakerPrompt({
        speaker: speaker as any,
        listener: listener as any,
        relationship: relationship as any,
        context,
      });

      let speakerResponse: { content: string; intent: DialogueIntent; emotion: string };
      try {
        speakerResponse = await llmClient.chatJSON<typeof speakerResponse>(
          speakerPrompt.system,
          speakerPrompt.user,
          { temperature: 0.8 }
        );
      } catch (error) {
        logger.warn('说话人 LLM 调用失败，使用默认对话', { speakerId, error: (error as Error).message });
        speakerResponse = {
          content: `（对 ${listener.name} 点了点头）`,
          intent: { type: 'greet' },
          emotion: '平静',
        };
      }

      // 3. 保存说话人的对话
      const speakerDialogue = this.saveDialogue({
        speakerId,
        speakerName: speaker.name,
        listenerId,
        listenerName: listener.name,
        content: speakerResponse.content,
        intent: speakerResponse.intent,
        emotion: speakerResponse.emotion,
        location: context.location,
        whoElseIsHere: context.whoElseIsHere,
      });

      // 4. 判断是否需要回应
      const needsResponse = this.isIntentRequiresResponse(speakerResponse.intent);
      if (!needsResponse) {
        return { speakerDialogue, relationshipChanges };
      }

      // 5. 构建回应人 Prompt 并调用 LLM
      const responderPrompt = buildResponderPrompt({
        speaker: speaker as any,
        listener: listener as any,
        relationship: relationship as any,
        dialogue: speakerDialogue,
        context,
      });

      let listenerResponse: { content: string; intent: DialogueIntent; emotion: string };
      try {
        listenerResponse = await llmClient.chatJSON<typeof listenerResponse>(
          responderPrompt.system,
          responderPrompt.user,
          { temperature: 0.8 }
        );
      } catch (error) {
        logger.warn('回应人 LLM 调用失败', { listenerId, error: (error as Error).message });
        listenerResponse = {
          content: '嗯。',
          intent: { type: 'chat', topic: '' },
          emotion: '平淡',
        };
      }

      // 6. 保存回应人的对话
      const listenerDialogue = this.saveDialogue({
        speakerId: listenerId,
        speakerName: listener.name,
        listenerId,
        listenerName: speaker.name,
        content: listenerResponse.content,
        intent: listenerResponse.intent,
        emotion: listenerResponse.emotion,
        location: context.location,
        whoElseIsHere: context.whoElseIsHere,
      });

      // 7. 更新关系
      const trustChange = this.calculateTrustChange(speakerResponse, listenerResponse);
      this.updateRelationship(speakerId, listenerId, trustChange, '对话');
      this.updateRelationship(listenerId, speakerId, trustChange, '对话');
      relationshipChanges.push(
        { agentId: speakerId, targetId: listenerId, change: trustChange, reason: '对话' },
        { agentId: listenerId, targetId: speakerId, change: trustChange, reason: '对话' },
      );

      // 8. 如果是交易意图且双方同意
      if (this.isTransactional(speakerResponse.intent) && this.isAcceptance(listenerResponse.intent)) {
        await this.executeTransaction(speakerId, listenerId, speakerResponse.intent);
      }

      return { speakerDialogue, listenerDialogue, relationshipChanges };
    } catch (error) {
      logger.error('对话引擎异常', { speakerId, listenerId, error: (error as Error).message });
      throw error;
    }
  }

  // -------------------- 私有方法 --------------------

  private getAgent(id: string): any { // eslint-disable-line @typescript-eslint/no-explicit-any
    return this.db.prepare('SELECT * FROM agents WHERE id = ?').get(id);
  }

  private getRelationship(agentId: string, targetId: string): any { // eslint-disable-line @typescript-eslint/no-explicit-any
    return this.db.prepare('SELECT * FROM relationships WHERE agent_id = ? AND target_id = ?').get(agentId, targetId);
  }

  private saveDialogue(params: {
    speakerId: string;
    speakerName: string;
    listenerId: string;
    listenerName: string;
    content: string;
    intent: DialogueIntent;
    emotion: string;
    location: string;
    whoElseIsHere: string[];
  }): AgentDialogue {
    const id = `dlg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO dialogues (id, speaker_id, listener_id, content, intent, emotion, location, who_else_here, day, time_of_day, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      params.speakerId,
      params.listenerId,
      params.content,
      JSON.stringify(params.intent),
      params.emotion,
      params.location,
      JSON.stringify(params.whoElseIsHere),
      0, // day, 简化
      '', // timeOfDay, 简化
      now,
    );

    return {
      id,
      speakerId: params.speakerId,
      speakerName: params.speakerName,
      listenerId: params.listenerId,
      listenerName: params.listenerName,
      content: params.content,
      intent: params.intent,
      metadata: {
        location: params.location,
        whoElseIsHere: params.whoElseIsHere,
        emotion: params.emotion,
      },
      day: 0,
      timeOfDay: '',
      location: params.location,
      createdAt: now,
    };
  }

  private isIntentRequiresResponse(intent: DialogueIntent): boolean {
    const typesRequiringResponse = ['propose_trade', 'ask_favor', 'challenge', 'persuade', 'greet', 'chat', 'invite_cooperation'];
    return typesRequiringResponse.includes(intent.type);
  }

  private isTransactional(intent: DialogueIntent): boolean {
    return intent.type === 'propose_trade';
  }

  private isAcceptance(intent: DialogueIntent): boolean {
    return intent.type === 'accept_trade';
  }

  private calculateTrustChange(speaker: { emotion: string; intent: DialogueIntent }, listener: { emotion: string; intent: DialogueIntent }): number {
    let change = 2; // 基础对话 +2 信任

    // 积极情绪增加信任
    if (speaker.emotion === '开心' || speaker.emotion === '兴奋') change += 1;
    if (listener.emotion === '开心' || listener.emotion === '兴奋') change += 1;

    // 消极情绪减少信任
    if (speaker.emotion === '愤怒' || speaker.emotion === '厌恶') change -= 3;
    if (listener.emotion === '愤怒' || listener.emotion === '厌恶') change -= 3;

    // 威胁大幅减少
    if (speaker.intent.type === 'threat') change -= 5;
    if (listener.intent.type === 'threat') change -= 5;

    // 拒绝交易略减
    if (listener.intent.type === 'reject_trade') change -= 2;

    return Math.max(-10, Math.min(10, change));
  }

  private updateRelationship(agentId: string, targetId: string, trustChange: number, reason: string): void {
    const existing = this.getRelationship(agentId, targetId);
    if (existing) {
      const newTrust = Math.max(-100, Math.min(100, existing.trust + trustChange));
      this.db.prepare(
        "UPDATE relationships SET trust = ?, interactions = interactions + 1, last_interaction = datetime('now') WHERE agent_id = ? AND target_id = ?"
      ).run(newTrust, agentId, targetId);
    } else {
      this.db.prepare(
        "INSERT INTO relationships (agent_id, target_id, trust, type, interactions, last_interaction) VALUES (?, ?, ?, 'acquaintance', 1, datetime('now'))"
      ).run(agentId, targetId, Math.max(-100, Math.min(100, trustChange)));
    }
  }

  private async executeTransaction(speakerId: string, listenerId: string, intent: DialogueIntent): Promise<void> {
    if (intent.type !== 'propose_trade') return;

    const { item, price } = intent as { type: 'propose_trade'; item: string; price: number };
    if (!item || !price) return;

    // 说话人给钱，听话人给物品（简化）
    const speaker = this.getAgent(speakerId);
    if (!speaker || speaker.money < price) {
      logger.warn(`交易失败: ${speakerId} 钱不够`, { price, money: speaker?.money });
      return;
    }

    this.db.prepare('UPDATE agents SET money = money - ? WHERE id = ?').run(price, speakerId);
    this.db.prepare('UPDATE agents SET money = money + ? WHERE id = ?').run(price, listenerId);

    logger.info(`交易完成: ${speakerId} → ${listenerId}, ${item} for ${price}文`);
  }
}
