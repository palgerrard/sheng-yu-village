import { v4 as uuidv4 } from 'uuid';
import type { RelationshipType } from '@sheng-yu-village/shared';
import { NPC_PRESETS } from '@sheng-yu-village/shared';
import { getDb, toJsonColumn } from './database';
import { logger } from '../utils/logger';

// ==================== NPC Relationship Presets ====================

interface SeedRelationship {
  agentId: string;
  targetId: string;
  trust: number;
  type: RelationshipType;
  impression: string;
  interactions: number;
}

/**
 * Preset relationships based on SPEC_V1.md Section 12.11.
 * These reflect the established relationships from the 仙剑 story:
 * - 李大娘 raised 李逍遥 (婶侄)
 * - 皇甫英 protects 李逍遥 (secret guardian)
 * - 王小虎 is 李逍遥's fan/disciple
 * - 丁香兰 and 丁秀兰 both secretly love 李逍遥
 * - 赵灵儿 has a connection to 李逍遥
 * - 林月如 is a rival/friend
 * - 老王 is 王小虎's father
 * - 洪大夫 is the village doctor
 * - 阿奴 is mysterious
 */
const NPC_RELATIONSHIPS: SeedRelationship[] = [
  // 李大娘 ↔ 李逍遥 (婶侄，亲密)
  { agentId: 'lidaniang', targetId: 'lixiaoyao', trust: 80, type: 'closeFriend', impression: '从小带大的侄子，虽然贪玩但心地善良。总是操心他的将来。', interactions: 100 },
  { agentId: 'lixiaoyao', targetId: 'lidaniang', trust: 70, type: 'closeFriend', impression: '婶婶虽然严厉但对我很好。逍遥客栈的饭菜全是她做的。怕她唠叨但也很爱她。', interactions: 100 },

  // 皇甫英 ↔ 李逍遥 (暗中保护)
  { agentId: 'huangfuying', targetId: 'lixiaoyao', trust: 60, type: 'friend', impression: '三思兄的孩子，一定要保护好他。但这孩子的身世...还不能告诉他。', interactions: 50 },
  { agentId: 'lixiaoyao', targetId: 'huangfuying', trust: 40, type: 'acquaintance', impression: '皇甫大叔，住村子边上。有点神秘，不怎么说话，但好像一直注意着我。', interactions: 30 },

  // 皇甫英 ↔ 李大娘 (老相识)
  { agentId: 'huangfuying', targetId: 'lidaniang', trust: 55, type: 'friend', impression: '三思兄的妻子，坚强的女人。一个人把客栈经营得这么好。', interactions: 40 },
  { agentId: 'lidaniang', targetId: 'huangfuying', trust: 45, type: 'acquaintance', impression: '村子里的老人，好像和逍遥的父母有些渊源。不太爱说话。', interactions: 40 },

  // 王小虎 ↔ 李逍遥 (迷弟)
  { agentId: 'wangxiaohu', targetId: 'lixiaoyao', trust: 90, type: 'bestFriend', impression: '逍遥哥哥太厉害了！我要变得像他一样强！总想拜他为师。', interactions: 80 },
  { agentId: 'lixiaoyao', targetId: 'wangxiaohu', trust: 55, type: 'friend', impression: '小虎这孩子挺憨的，对我总是崇拜的眼神。偶尔教他两招。', interactions: 80 },

  // 老王 ↔ 王小虎 (父子)
  { agentId: 'laowang', targetId: 'wangxiaohu', trust: 70, type: 'closeFriend', impression: '我儿子，虽然嫌弃我啰嗦，但我知道他心里孝顺。', interactions: 90 },
  { agentId: 'wangxiaohu', targetId: 'laowang', trust: 60, type: 'friend', impression: '爹总爱吹牛，有点丢人。但他是好人。', interactions: 90 },

  // 老王 ↔ 李逍遥 (同乡)
  { agentId: 'laowang', targetId: 'lixiaoyao', trust: 50, type: 'acquaintance', impression: '李三思的儿子，长得跟三思一个模子刻出来的。当年南盗侠救了我一命...', interactions: 30 },
  { agentId: 'lixiaoyao', targetId: 'laowang', trust: 40, type: 'acquaintance', impression: '老王叔，小虎他爹。说话有点啰嗦，总提什么南盗侠。', interactions: 30 },

  // 丁香兰 ↔ 李逍遥 (暗恋)
  { agentId: 'dingxianglan', targetId: 'lixiaoyao', trust: 75, type: 'friend', impression: '逍遥是个好人，经常帮客栈干活。他...很阳光。（脸红）', interactions: 60 },
  { agentId: 'lixiaoyao', targetId: 'dingxianglan', trust: 50, type: 'acquaintance', impression: '香兰姐，手很巧，经常帮大家缝衣服。挺安静的。', interactions: 60 },

  // 丁秀兰 ↔ 李逍遥 (暗恋)
  { agentId: 'dingxiulan', targetId: 'lixiaoyao', trust: 72, type: 'friend', impression: '逍遥哥，他笑起来真好看。我给他做了新鞋，不知道他喜不喜欢...', interactions: 55 },
  { agentId: 'lixiaoyao', targetId: 'dingxiulan', trust: 48, type: 'acquaintance', impression: '秀兰，做的腊八粥很好喝。好像总偷偷看我。', interactions: 55 },

  // 丁香兰 ↔ 丁秀兰 (姐妹)
  { agentId: 'dingxianglan', targetId: 'dingxiulan', trust: 85, type: 'closeFriend', impression: '我亲妹妹，虽然有时候我行我素的，但心肠好。', interactions: 100 },
  { agentId: 'dingxiulan', targetId: 'dingxianglan', trust: 85, type: 'closeFriend', impression: '姐姐什么都好，就是太沉稳了。我们两个都喜欢逍遥哥...不说这个了。', interactions: 100 },

  // 赵灵儿 ↔ 李逍遥 (命运相遇)
  { agentId: 'zhaolinger', targetId: 'lixiaoyao', trust: 65, type: 'friend', impression: '逍遥哥哥人很好，带我认识这个村子。他说的话虽然有时候听不太懂，但我觉得很温暖。', interactions: 20 },
  { agentId: 'lixiaoyao', targetId: 'zhaolinger', trust: 60, type: 'friend', impression: '灵儿，从仙灵岛来的姑娘，长得真好看。好像什么都不懂，但感觉很特别。', interactions: 20 },

  // 林月如 ↔ 李逍遥 (欢喜冤家)
  { agentId: 'linyueru', targetId: 'lixiaoyao', trust: 35, type: 'acquaintance', impression: '这家伙油嘴滑舌的，一看就不靠谱。不过...好像也没那么讨厌。哼！', interactions: 15 },
  { agentId: 'lixiaoyao', targetId: 'linyueru', trust: 30, type: 'acquaintance', impression: '那个拿鞭子的姑娘，好凶！但感觉武功挺厉害的。', interactions: 15 },

  // 林月如 ↔ 赵灵儿 (潜在竞争)
  { agentId: 'linyueru', targetId: 'zhaolinger', trust: 10, type: 'stranger', impression: '那个白衣女子，看起来柔柔弱弱的，逍遥怎么老围着她转？', interactions: 5 },
  { agentId: 'zhaolinger', targetId: 'linyueru', trust: 15, type: 'stranger', impression: '那个拿鞭子的姐姐好像不太喜欢我...是我做错了什么吗？', interactions: 5 },

  // 阿奴 ↔ 赵灵儿 (同族之缘)
  { agentId: 'anu', targetId: 'zhaolinger', trust: 45, type: 'acquaintance', impression: '这个姐姐身上有种特殊的气息...好像跟苗疆有关系？要继续观察。', interactions: 8 },
  { agentId: 'zhaolinger', targetId: 'anu', trust: 35, type: 'stranger', impression: '那个小姑娘好调皮，上次在市集上好像对我做了什么恶作剧。', interactions: 8 },

  // 阿奴 ↔ 李逍遥 (好奇)
  { agentId: 'anu', targetId: 'lixiaoyao', trust: 25, type: 'stranger', impression: '这个人看起来傻乎乎的，但他身边的那个白衣姐姐...有意思。', interactions: 5 },
  { agentId: 'lixiaoyao', targetId: 'anu', trust: 20, type: 'stranger', impression: '那个小丫头，上次差点被她整了。看着天真，其实鬼精鬼精的。', interactions: 5 },

  // 洪大夫 (村医，与大家关系平和)
  { agentId: 'hongdaifu', targetId: 'lixiaoyao', trust: 50, type: 'acquaintance', impression: '逍遥这孩子经常带伤来，不是跌了就是被打了。年轻人精力旺盛啊。', interactions: 40 },
  { agentId: 'lixiaoyao', targetId: 'hongdaifu', trust: 45, type: 'acquaintance', impression: '洪大夫，人挺好的，就是看病有点慢。药铺虽然小但药挺全。', interactions: 40 },
  { agentId: 'hongdaifu', targetId: 'lidaniang', trust: 55, type: 'friend', impression: '李大娘是村里最靠谱的人，客栈的汤经常给我送一份，感动。', interactions: 50 },
  { agentId: 'lidaniang', targetId: 'hongdaifu', trust: 50, type: 'acquaintance', impression: '洪大夫人好，经常给穷人免费看病。药铺就在市集旁边，挺方便。', interactions: 50 },

  // 李大娘 ↔ 丁家姐妹 (邻居)
  { agentId: 'lidaniang', targetId: 'dingxianglan', trust: 55, type: 'friend', impression: '香兰这姑娘不错，手艺好又勤快。要是能给我家逍遥当媳妇就好了。', interactions: 50 },
  { agentId: 'lidaniang', targetId: 'dingxiulan', trust: 50, type: 'acquaintance', impression: '秀兰也挺乖的，做的腊八粥不错。', interactions: 45 },
];

// ==================== Seed Functions ====================

/**
 * Insert all 11 NPC agents into the database.
 * Skips if agents already exist (idempotent).
 */
function seedAgents(): void {
  const db = getDb();
  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO agents (
      id, name, type, age, gender, role, personality, catchphrase, backstory,
      npc_role, health, energy, mood, hunger,
      strength, intelligence, charm, combat, luck,
      location, home, money, inventory, skills, shop_id
    ) VALUES (
      @id, @name, @type, @age, @gender, @role, @personality, @catchphrase, @backstory,
      @npc_role, @health, @energy, @mood, @hunger,
      @strength, @intelligence, @charm, @combat, @luck,
      @location, @home, @money, @inventory, @skills, @shop_id
    )
  `);

  for (const npc of NPC_PRESETS) {
    insertStmt.run({
      id: npc.id,
      name: npc.name,
      type: 'npc',
      age: npc.age,
      gender: npc.gender,
      role: npc.role,
      personality: npc.personality,
      catchphrase: npc.catchphrase ?? null,
      backstory: npc.backstory,
      npc_role: npc.npcRole,
      health: 100,
      energy: 100,
      mood: 70,
      hunger: 0,
      strength: 50,
      intelligence: 50,
      charm: 50,
      combat: 10,
      luck: 50,
      location: npc.initialLocation,
      home: npc.home,
      money: npc.initialMoney,
      inventory: toJsonColumn([]),
      skills: toJsonColumn(npc.skills),
      shop_id: npc.shopId ?? null,
    });
  }

  logger.info(`Seeded ${NPC_PRESETS.length} NPC agents`);
}

/**
 * Create the two fixed NPC shops: 逍遥客栈 and 洪记药铺.
 */
function seedShops(): void {
  const db = getDb();
  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO shops (id, name, type, owner_id, location, inventory, prices, employees)
    VALUES (@id, @name, @type, @owner_id, @location, @inventory, @prices, @employees)
  `);

  const shops = [
    {
      id: 'inn_xiaoyao',
      name: '逍遥客栈',
      type: 'inn',
      owner_id: 'lidaniang',
      location: '逍遥客栈',
      inventory: toJsonColumn([
        { itemName: '阳春面', quantity: 20, costPrice: 15 },
        { itemName: '红烧鱼', quantity: 10, costPrice: 25 },
        { itemName: '白米饭', quantity: 30, costPrice: 5 },
        { itemName: '茶水', quantity: 50, costPrice: 5 },
        { itemName: '白酒', quantity: 10, costPrice: 20 },
        { itemName: '腊八粥', quantity: 15, costPrice: 12 },
      ]),
      prices: toJsonColumn({
        '阳春面': 30,
        '红烧鱼': 50,
        '白米饭': 15,
        '茶水': 15,
        '白酒': 40,
        '腊八粥': 25,
      }),
      employees: toJsonColumn([]),
    },
    {
      id: 'clinic_hong',
      name: '洪记药铺',
      type: 'clinic',
      owner_id: 'hongdaifu',
      location: '洪记药铺',
      inventory: toJsonColumn([
        { itemName: '金银花', quantity: 15, costPrice: 25 },
        { itemName: '当归', quantity: 10, costPrice: 30 },
        { itemName: '止血草', quantity: 20, costPrice: 8 },
        { itemName: '药品', quantity: 10, costPrice: 25 },
      ]),
      prices: toJsonColumn({
        '金银花': 50,
        '当归': 60,
        '止血草': 20,
        '药品': 50,
      }),
      employees: toJsonColumn([]),
    },
  ];

  for (const shop of shops) {
    insertStmt.run(shop);
  }

  logger.info('Seeded 2 NPC shops');
}

/**
 * Insert preset relationships between NPCs.
 * Skips if relationship already exists (idempotent).
 */
function seedRelationships(): void {
  const db = getDb();
  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO relationships (agent_id, target_id, trust, type, impression, interactions, debts)
    VALUES (@agent_id, @target_id, @trust, @type, @impression, @interactions, @debts)
  `);

  const countBefore = (db.prepare('SELECT COUNT(*) as count FROM relationships').get() as { count: number }).count;

  for (const rel of NPC_RELATIONSHIPS) {
    insertStmt.run({
      agent_id: rel.agentId,
      target_id: rel.targetId,
      trust: rel.trust,
      type: rel.type,
      impression: rel.impression,
      interactions: rel.interactions,
      debts: toJsonColumn([]),
    });
  }

  const countAfter = (db.prepare('SELECT COUNT(*) as count FROM relationships').get() as { count: number }).count;
  const inserted = countAfter - countBefore;
  logger.info(`Seeded ${inserted} NPC relationships (${countAfter} total)`);
}

/**
 * Initialize the world_state table with starting values.
 */
function seedWorldState(): void {
  const db = getDb();
  const upsertStmt = db.prepare(`
    INSERT OR REPLACE INTO world_state (key, value) VALUES (@key, @value)
  `);

  const stateEntries = [
    { key: 'current_day', value: '1' },
    { key: 'current_hour', value: '5' },
    { key: 'weather', value: 'sunny' },
    { key: 'season', value: 'spring' },
  ];

  for (const entry of stateEntries) {
    upsertStmt.run(entry);
  }

  logger.info('Initialized world state (day=1, hour=5, weather=sunny, season=spring)');
}

/**
 * Run all seed functions. Idempotent - safe to call multiple times.
 * Must be called after initDatabase().
 */
export function seedDatabase(): void {
  logger.info('Starting database seeding...');

  const db = getDb();
  const seedTx = db.transaction(() => {
    seedAgents();
    seedShops();
    seedRelationships();
    seedWorldState();
  });

  seedTx();
  logger.info('Database seeding completed');
}
