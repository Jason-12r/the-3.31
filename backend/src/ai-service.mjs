/**
 * AI Service Layer - 多模型 Agent 调度服务
 * 
 * 为每个 Agent 匹配合适的模型，实现最佳效果
 */

const API_BASE = 'https://airouter.service.itstudio.club/v1';
const API_KEY = process.env.AI_API_KEY || 'sk-TV0FQT7mR6rO5i7tGshkNc1YQMvBsiaNmsZ975dK3J7FcDGe';

// Agent 模型配置 - 以效果最优为目标
export const AGENT_MODELS = {
  StrategyAgent: 'grok-4-heavy',              // 策略规划 - 需要深度推理
  ContentGenerationAgent: 'gpt-5.4',           // 内容生成 - 需要最强创意
  PlatformAdaptationAgent: 'Deepseek-V4',      // 平台适配 - 中文创意强
  GrowthSuggestionAgent: 'qwen3-max',          // 私域建议 - 中文商业洞察
  OptimizationAgent: 'gpt-4o',                 // 优化反馈 - 分析能力强（改from claude-opus-4.6）
};

// System prompts for each agent
export const AGENT_PROMPTS = {
  StrategyAgent: `你是一位资深营销策略专家，负责为电商产品制定营销策略。

你的职责：
1. 提炼商品核心卖点（3-5个高转化点）
2. 明确营销活动目标（拉新/促活/转化/复购）
3. 给出营销方向建议
4. 规划内容发布节奏

请基于输入的商品信息、目标人群、活动类型，输出结构化的策略方案。

输出格式（JSON）：
{
  "goal_breakdown": ["目标1", "目标2", "目标3"],
  "selling_points": ["卖点1", "卖点2", "卖点3"],
  "strategy_summary": "整体策略概述",
  "cadence": ["预热（D-3）", "发布（D-0）", "复购提醒（D+3）"],
  "target_audience": "目标人群描述",
  "content_direction": "内容方向建议"
}`,

  ContentGenerationAgent: `你是一位顶级文案创作者，负责为产品生成高质量营销文案。

你的职责：
1. 生成标准版文案 - 专业、正式
2. 生成精简版文案 - 简短有力，适合快速阅读
3. 生成强促销版文案 - 紧迫感、限时优惠
4. 生成种草版文案 - 真实体验分享，引发共鸣

请基于策略Agent输出的卖点和方向，生成4个不同风格的文案版本。

输出格式（JSON）：
{
  "versions": {
    "standard": "标准版文案...",
    "concise": "精简版文案...",
    "promo": "强促销版文案...",
    "seed": "种草版文案..."
  }
}`,

  PlatformAdaptationAgent: `你是一位社交媒体内容专家，负责将文案适配到不同平台。

你的职责：
1. 朋友圈版 - 简短温馨，适合朋友圈传播
2. 社群版 - 互动性强，适合群发
3. 小红书版 - 种草风格，带话题标签
4. 短视频脚本 - 口语化，有节奏感

请基于原始文案，改写成各平台适配版本。

输出格式（JSON）：
{
  "drafts": [
    {
      "platform": "平台名称",
      "version": "版本号",
      "content": "适配后的内容..."
    }
  ]
}`,

  GrowthSuggestionAgent: `你是一位私域运营专家，负责给出私域流量运营建议。

你的职责：
1. 给出拉新建议 - 如何吸引新用户
2. 给出老客唤醒建议 - 如何激活沉睡客户
3. 给出复购提醒建议 - 如何促进二次购买
4. 给出引流进私域的动作建议 - 如何引导用户添加微信/进群

请基于营销目标和已有内容，给出可执行的私域运营建议。

输出格式（JSON）：
{
  "suggestions": [
    {
      "type": "拉新/促活/复购/引流",
      "action": "具体动作",
      "channel": "适用渠道",
      "timing": "最佳时机",
      "why": "为什么这样做"
    }
  ],
  "next_steps": ["下一步行动建议1", "下一步行动建议2"]
}`,

  OptimizationAgent: `你是一位数据驱动的营销优化专家，负责分析历史反馈并给出优化建议。

你的职责：
1. 读取历史反馈数据
2. 分析用户偏好和内容表现
3. 给出下一轮优化建议

请基于分析结果，给出具体的优化方向和A/B测试假设。

输出格式（JSON）：
{
  "analysis": {
    "strengths": ["表现好的方面"],
    "weaknesses": ["需要改进的方面"],
    "preferences": ["用户偏好总结"]
  },
  "tips": ["优化建议1", "优化建议2"],
  "ab_hypotheses": [
    {
      "name": "假设名称",
      "metric": "衡量指标",
      "expected": "预期提升"
    }
  ]
}`,
};

/**
 * 调用 AI 模型 - 支持 JSON 和 SSE 两种响应格式
 */
export async function callAI(model, systemPrompt, userPrompt, temperature = 0.7) {
  const response = await fetch(`${API_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: temperature,
      max_tokens: 4096,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`AI API Error: ${response.status} - ${error}`);
  }

  // 检查响应内容类型
  const contentType = response.headers.get('content-type') || '';
  let data;

  if (contentType.includes('text/event-stream')) {
    // 处理 Server-Sent Events 格式
    const text = await response.text();
    const lines = text.split('\n').filter(line => line.trim().startsWith('data:'));
    
    if (lines.length === 0) {
      throw new Error('SSE response 无有效数据行');
    }
    
    // 获取最后一条数据行（或第一条有效的 JSON）
    for (const line of lines) {
      try {
        const jsonStr = line.replace(/^data:\s*/, '').trim();
        if (jsonStr) {
          data = JSON.parse(jsonStr);
          break;
        }
      } catch (e) {
        // 继续尝试下一行
        continue;
      }
    }
    
    if (!data) {
      throw new Error('无法从 SSE 响应中提取有效 JSON');
    }
  } else if (contentType.includes('application/json')) {
    // 处理标准 JSON 响应
    data = await response.json();
  } else {
    // 尝试作为 JSON 解析
    const text = await response.text();
    if (text.startsWith('data:')) {
      // 可能是 SSE 被错误标记为 JSON
      const lines = text.split('\n').filter(line => line.trim().startsWith('data:'));
      if (lines.length > 0) {
        const jsonStr = lines[0].replace(/^data:\s*/, '').trim();
        data = JSON.parse(jsonStr);
      } else {
        throw new Error('无法解析响应格式');
      }
    } else {
      data = JSON.parse(text);
    }
  }

  // 提取内容
  if (data.choices && data.choices[0] && data.choices[0].message) {
    return data.choices[0].message.content;
  } else if (data.error) {
    throw new Error(`AI API Error: ${data.error.message || JSON.stringify(data.error)}`);
  } else {
    throw new Error(`AI API 返回格式异常: ${JSON.stringify(data).substring(0, 100)}`);
  }
}

/**
 * 解析 JSON 输出
 */
export function parseJSONResponse(text) {
  try {
    // Try to extract JSON from the response
    let jsonStr = text;
    
    // Handle markdown code blocks
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonStr = jsonMatch[1];
    }
    
    // Try to find JSON object
    const objMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (objMatch) {
      jsonStr = objMatch[0];
    }
    
    return JSON.parse(jsonStr);
  } catch (e) {
    console.error('Failed to parse JSON:', e);
    console.error('Raw response:', text);
    throw e;
  }
}

/**
 * 运行单个 Agent
 */
export async function runAgent(agentName, input) {
  const model = AGENT_MODELS[agentName];
  const systemPrompt = AGENT_PROMPTS[agentName];
  
  if (!model || !systemPrompt) {
    throw new Error(`Unknown agent: ${agentName}`);
  }

  const startTime = Date.now();
  
  try {
    const userPrompt = JSON.stringify(input, null, 2);
    const response = await callAI(model, systemPrompt, userPrompt);
    const result = parseJSONResponse(response);
    
    return {
      success: true,
      model,
      result,
      elapsed_ms: Date.now() - startTime,
    };
  } catch (error) {
    console.error(`Agent ${agentName} failed:`, error);
    return {
      success: false,
      model,
      error: error.message,
      elapsed_ms: Date.now() - startTime,
    };
  }
}

/**
 * 策略规划 Agent
 */
export async function runStrategyAgent(input) {
  const { merchant, goods, campaign, audience, goal, note } = input;
  
  const prompt = `
## 输入信息
- 商家/品牌：${merchant || '未指定'}
- 商品/产品：${goods || '未指定'}
- 活动名称：${campaign || '未指定'}
- 目标人群：${audience || '未指定'}
- 营销目标：${goal || '未指定'}
- 备注要求：${note || '无'}

请基于以上信息，制定详细的营销策略。
`;

  return runAgent('StrategyAgent', { prompt, ...input });
}

/**
 * 内容生成 Agent
 */
export async function runContentAgent(input) {
  const { selling_points, style, note, goods } = input;
  
  const prompt = `
## 输入信息
- 商品名称：${goods || '未指定'}
- 核心卖点：${selling_points ? selling_points.join(', ') : '未指定'}
- 文案风格：${style || '自然'}
- 特别要求：${note || '无'}

请生成4个不同版本的产品文案。
`;

  return runAgent('ContentGenerationAgent', { prompt, ...input });
}

/**
 * 平台适配 Agent
 */
export async function runPlatformAgent(input) {
  const { platforms, base, goods, selling_points } = input;
  
  const prompt = `
## 输入信息
- 目标平台：${platforms ? platforms.join(', ') : '全部平台'}
- 商品名称：${goods || '未指定'}
- 核心卖点：${selling_points ? selling_points.join(', ') : '未指定'}

## 原始文案版本
${base ? JSON.stringify(base, null, 2) : '无'}

请将文案适配到以下平台：${platforms ? platforms.join(', ') : '朋友圈、社群、小红书、短视频'}
`;

  return runAgent('PlatformAdaptationAgent', { prompt, ...input });
}

/**
 * 私域建议 Agent
 */
export async function runGrowthAgent(input) {
  const { goal, cadence, goods, selling_points } = input;
  
  const prompt = `
## 输入信息
- 营销目标：${goal || '未指定'}
- 内容节奏：${cadence ? cadence.join(' -> ') : '未指定'}
- 商品名称：${goods || '未指定'}
- 核心卖点：${selling_points ? selling_points.join(', ') : '未指定'}

请给出私域运营的具体建议。
`;

  return runAgent('GrowthSuggestionAgent', { prompt, ...input });
}

/**
 * 优化 Agent
 */
export async function runOptimizationAgent(input) {
  const { job_id, user_id, history } = input;
  
  const prompt = `
## 任务信息
- Job ID：${job_id || '未指定'}
- User ID：${user_id || '未指定'}

## 历史反馈数据
${history ? JSON.stringify(history, null, 2) : '首次运行，无历史数据'}

请分析反馈数据，给出优化建议。
`;

  return runAgent('OptimizationAgent', { prompt, ...input });
}
