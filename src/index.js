import api, { route, storage } from "@forge/api";

// API Configuration
const ORCHO_API_BASE_URL = 'https://app.orcho.ai/risk'; // Updated to new endpoint
const ORCHO_API_KEY = 'test_key_orcho_12345';

// TEST MODE: Set to true to use mock responses instead of real API calls
const USE_MOCK_API = false;

/**
 * Get mock risk assessment response for testing
 */
function getMockRiskAssessment() {
  return {
    overall_risk_level: 'medium',
    overall_score: 0.65,
    recommendations: [
      'MONITOR - Medium risk detected',
      'Review input validation requirements',
      'Consider additional error handling',
      'Test edge cases thoroughly'
    ],
    scores: {
      data_sensitivity: 0.7,
      input_clarity: 0.6,
      blast_radius: 0.65,
      complexity: 0.55
    },
    computations: {
      risk_factors: ['input_validation', 'error_handling', 'data_processing'],
      confidence: 0.85
    },
    input_clarity_suggestions: [
      'Specify which database and table',
      'Clarify migration strategy',
      'Add rollback procedures'
    ],
    data_sensitivity_evidence: [
      'user_email field',
      'existing data migration'
    ],
    blast_radius_affected_files: [],
    timestamp: new Date().toISOString()
  };
}

/**
 * Trigger handler: Called automatically when an issue is created
 */
export async function run(event, context) {
  console.log('🎯 ORCHO: Trigger fired - Issue created');
  console.log('Event received:', JSON.stringify(event, null, 2));
  console.log('Context:', JSON.stringify(context, null, 2));
  
  try {
    const issue = event.issue;
    const issueKey = issue?.key;
    const cloudId = context?.installContext;
    
    if (!issueKey) {
      console.log('❌ ORCHO: No issue key in trigger event');
      return;
    }
    
    console.log(`🚀 ORCHO: Processing newly created issue ${issueKey}`);
    
    // Fetch complete issue details including attachments
    const issueResponse = await api.asApp().requestJira(
      route`/rest/api/3/issue/${issueKey}?expand=renderedFields,names,schema,transitions,operations,editmeta,changelog,attachment`
    );
    
    if (!issueResponse.ok) {
      console.error(`❌ ORCHO: Failed to fetch issue: ${issueResponse.status}`);
      return;
    }
    
    const issueData = await issueResponse.json();
    const parsedTicket = parseTicketInformation(issueData, cloudId);
    
    // Check for code file attachments (just collect names, no download)
    const attachments = issueData.fields?.attachment || [];
    console.log(`📎 ORCHO: Found ${attachments.length} total attachments`);
    
    const codeFileNames = [];
    for (const attachment of attachments) {
      if (isCodeFile(attachment.filename)) {
        codeFileNames.push(attachment.filename);
        console.log(`📎 ORCHO: Code file detected: ${attachment.filename}`);
      }
    }
    
    const hasCodeFiles = codeFileNames.length > 0;
    console.log(`📊 ORCHO: Code files found: ${hasCodeFiles ? codeFileNames.join(', ') : 'none'}`);
    
    // Call appropriate API endpoint based on whether we have code files
    const apiResult = hasCodeFiles 
      ? await callOrchoRiskAPIWithContext(parsedTicket, codeFileNames)
      : await callOrchoRiskAPIPromptOnly(parsedTicket);
    
    if (apiResult.success) {
      console.log(`✅ ORCHO: Risk assessment completed for ${issueKey}`);
      console.log(`📊 ORCHO: Risk Level: ${apiResult.overall_risk_level}, Score: ${apiResult.overall_score}`);
      
      // Store results in Forge storage for panel to display
      await storage.set(`risk-assessment-${issueKey}`, {
        ...apiResult,
        issueKey: issueKey,
        assessedAt: new Date().toISOString(),
        hasCodeAttachments: hasCodeFiles,
        attachedFiles: codeFileNames  // Just filenames
      });
      
      console.log(`💾 ORCHO: Stored risk assessment for ${issueKey}`);
    } else {
      console.error(`❌ ORCHO: API call failed: ${apiResult.error}`);
      
      // Store error state
      await storage.set(`risk-assessment-${issueKey}`, {
        success: false,
        error: apiResult.error,
        issueKey: issueKey,
        assessedAt: new Date().toISOString()
      });
    }
    
  } catch (error) {
    console.error('❌ ORCHO: Error in trigger handler:', error);
  }
}

/**
 * Call Orcho Risk Generation API - Prompt Only
 */
async function callOrchoRiskAPIPromptOnly(parsedTicket) {
  try {
    // Use mock response for testing
    if (USE_MOCK_API) {
      console.log('🧪 ORCHO: Using MOCK API response (test mode)');
      console.log('📝 ORCHO: Prompt length:', buildPromptFromTicket(parsedTicket).length);
      
      // Simulate network delay (1 second)
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const mockResult = getMockRiskAssessment();
      console.log('✅ ORCHO: Mock API response received');
      
      // Map mock response to our format
      return {
        success: true,
        overall_risk_level: mockResult.overall_risk_level,
        overall_score: mockResult.overall_score,
        probability_of_failure: mockResult.overall_score,
        consequence_of_failure: estimateConsequence(mockResult.scores),
        recommendations: mockResult.recommendations,
        scores: mockResult.scores,
        computations: mockResult.computations,
        input_clarity_suggestions: mockResult.input_clarity_suggestions ?? [],
        data_sensitivity_evidence: mockResult.data_sensitivity_evidence ?? [],
        blast_radius_affected_files: mockResult.blast_radius_affected_files ?? [],
        timestamp: mockResult.timestamp
      };
    }
    
    // Real API call
    const prompt = buildPromptFromTicket(parsedTicket);
    
    console.log('📤 ORCHO: Calling /api/v1/generate-risk (prompt only)');
    console.log('📝 ORCHO: Prompt length:', prompt.length);
    
    const response = await api.fetch(`${ORCHO_API_BASE_URL}/api/v1/generate-risk`, {
      method: 'POST',
      headers: {
        'X-API-Key': ORCHO_API_KEY,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ 
        prompt: prompt
      })
    });
    
    console.log('📥 ORCHO: API response status:', response.status);
    
    const result = await response.json();
    
    if (!response.ok) {
      console.error('❌ ORCHO: API error response:', result);
      return {
        success: false,
        error: result.error || `API error: ${response.status}`,
        details: result.details
      };
    }
    
    console.log('✅ ORCHO: API success response received');
    
    // Map API response to our format
    return {
      success: true,
      overall_risk_level: result.overall_risk_level,
      overall_score: result.overall_score,
      probability_of_failure: result.overall_score, // Use overall score as probability
      consequence_of_failure: estimateConsequence(result.scores),
      recommendations: result.recommendations || [],
      scores: result.scores,
      computations: result.computations,
      input_clarity_suggestions: result.computations?.input_clarity?.suggestions ?? [],
      data_sensitivity_evidence: result.computations?.data_sensitivity?.evidence ?? [],
      blast_radius_affected_files: result.computations?.blast_radius?.affected_files ?? [],
      timestamp: result.timestamp
    };
    
  } catch (error) {
    console.error('❌ ORCHO: Exception calling prompt-only API:', error);
    return {
      success: false,
      error: error.message || 'Unknown error calling risk API'
    };
  }
}

/**
 * Call Orcho Risk Generation API - With Context
 */
async function callOrchoRiskAPIWithContext(parsedTicket, codeFileNames) {
  try {
    // Use mock response for testing
    if (USE_MOCK_API) {
      console.log('🧪 ORCHO: Using MOCK API response with context (test mode)');
      console.log('📝 ORCHO: Prompt length:', buildPromptFromTicket(parsedTicket).length);
      console.log('📎 ORCHO: Code files:', codeFileNames.join(', '));
      
      // Simulate network delay (1 second)
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const mockResult = getMockRiskAssessment();
      // Slightly higher scores for context version
      mockResult.scores.blast_radius = 0.75;
      mockResult.overall_score = 0.68;
      
      console.log('✅ ORCHO: Mock API response with context received');
      
      // Map mock response to our format
      return {
        success: true,
        overall_risk_level: mockResult.overall_risk_level,
        overall_score: mockResult.overall_score,
        probability_of_failure: mockResult.overall_score,
        consequence_of_failure: estimateConsequence(mockResult.scores, true),
        recommendations: mockResult.recommendations,
        scores: mockResult.scores,
        computations: mockResult.computations,
        input_clarity_suggestions: mockResult.input_clarity_suggestions ?? [],
        data_sensitivity_evidence: mockResult.data_sensitivity_evidence ?? [],
        blast_radius_affected_files: mockResult.blast_radius_affected_files ?? [],
        timestamp: mockResult.timestamp,
        blast_radius: mockResult.scores.blast_radius
      };
    }
    
    // Real API call
    const prompt = buildPromptFromTicket(parsedTicket);
    
    console.log('📤 ORCHO: Calling /api/v1/generate-risk-with-context');
    console.log('📝 ORCHO: Prompt length:', prompt.length);
    console.log('📎 ORCHO: Code files:', codeFileNames.join(', '));
    
    // Build context object - send filenames as array (per API spec)
    const context = {
      current_file: codeFileNames[0] || 'unknown', // Use first file as entry point
      other_files: codeFileNames  // Just array of filenames
    };
    
    const response = await api.fetch(`${ORCHO_API_BASE_URL}/api/v1/generate-risk-with-context`, {
      method: 'POST',
      headers: {
        'X-API-Key': ORCHO_API_KEY,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ 
        prompt: prompt,
        context: context
      })
    });
    
    console.log('📥 ORCHO: API response status:', response.status);
    
    const result = await response.json();
    
    if (!response.ok) {
      console.error('❌ ORCHO: API error response:', result);
      return {
        success: false,
        error: result.error || `API error: ${response.status}`,
        details: result.details
      };
    }
    
    console.log('✅ ORCHO: API success response with context received');
    
    // Map API response to our format
    return {
      success: true,
      overall_risk_level: result.overall_risk_level,
      overall_score: result.overall_score,
      probability_of_failure: result.overall_score,
      consequence_of_failure: estimateConsequence(result.scores, true), // Higher with code context
      recommendations: result.recommendations || [],
      scores: result.scores,
      computations: result.computations,
      input_clarity_suggestions: result.computations?.input_clarity?.suggestions ?? [],
      data_sensitivity_evidence: result.computations?.data_sensitivity?.evidence ?? [],
      blast_radius_affected_files: result.computations?.blast_radius?.affected_files ?? [],
      timestamp: result.timestamp,
      blast_radius: result.scores?.blast_radius || 0
    };
    
  } catch (error) {
    console.error('❌ ORCHO: Exception calling context API:', error);
    return {
      success: false,
      error: error.message || 'Unknown error calling risk API'
    };
  }
}

/**
 * Estimate financial consequence based on risk scores
 */
function estimateConsequence(scores, hasCodeContext = false) {
  if (!scores) return 0;
  
  // Base calculation on blast radius if available, otherwise use average of all scores
  let baseScore = scores.blast_radius || 0;
  
  if (baseScore === 0) {
    // Calculate average of all scores if no blast radius
    const allScores = Object.values(scores);
    baseScore = allScores.reduce((sum, s) => sum + s, 0) / allScores.length;
  }
  
  // Scale consequence: $10k to $200k range
  const minCost = 10000;
  const maxCost = 200000;
  const baseCost = minCost + (baseScore * (maxCost - minCost));
  
  // Increase if we have code context (more accurate assessment)
  const contextMultiplier = hasCodeContext ? 1.2 : 1.0;
  
  return Math.round(baseCost * contextMultiplier);
}

/**
 * Build prompt from ticket information
 */
function buildPromptFromTicket(parsedTicket) {
  let prompt = '';
  if (parsedTicket.summary) prompt += `Issue: ${parsedTicket.summary}\n\n`;
  if (parsedTicket.description) prompt += `Description:\n${parsedTicket.description}\n\n`;
  if (parsedTicket.issueType) prompt += `Type: ${parsedTicket.issueType.name}\n`;
  if (parsedTicket.priority) prompt += `Priority: ${parsedTicket.priority.name}\n`;
  if (parsedTicket.labels?.length > 0) prompt += `Labels: ${parsedTicket.labels.join(', ')}\n`;
  return prompt.trim();
}

/**
 * Check if filename is a code file
 */
function isCodeFile(filename) {
  const codeExtensions = [
    '.py', '.js', '.ts', '.jsx', '.tsx',
    '.java', '.c', '.cpp', '.h', '.hpp',
    '.go', '.rs', '.rb', '.php', '.swift',
    '.kt', '.scala', '.cs', '.m', '.mm',
    '.sh', '.bash', '.sql', '.yaml', '.yml',
    '.json', '.xml', '.html', '.css', '.scss'
  ];
  return codeExtensions.some(ext => filename.toLowerCase().endsWith(ext));
}

/**
 * Parse ticket information from Jira issue data
 */
function parseTicketInformation(issueData, cloudId) {
  const fields = issueData.fields || {};
  const description = extractTextFromADF(fields.description);
  
  return {
    issueKey: issueData.key,
    summary: fields.summary || '',
    description: description,
    issueType: fields.issuetype ? {
      id: fields.issuetype.id,
      name: fields.issuetype.name
    } : null,
    priority: fields.priority ? {
      id: fields.priority.id,
      name: fields.priority.name
    } : null,
    labels: (fields.labels || []).map(l => typeof l === 'string' ? l : l.name),
    cloudId: cloudId
  };
}

/**
 * Extract text from Atlassian Document Format (ADF)
 */
function extractTextFromADF(adfContent) {
  if (!adfContent) return '';
  if (typeof adfContent === 'string') return adfContent;
  if (adfContent.content && Array.isArray(adfContent.content)) {
    let text = '';
    function extractText(node) {
      if (node.type === 'text') text += node.text || '';
      else if (node.type === 'hardBreak') text += '\n';
      else if (node.content && Array.isArray(node.content)) node.content.forEach(extractText);
    }
    adfContent.content.forEach(extractText);
    return text.trim();
  }
  return '';
}

/**
 * Automation action handler (for manual use in automation rules)
 */
export const automationRiskAssessment = async (event, context) => {
  try {
    console.log('🚀 ORCHO: Automation action triggered');
    console.log('🚀 ORCHO: Event:', JSON.stringify(event, null, 2));
    console.log('🚀 ORCHO: Context:', JSON.stringify(context, null, 2));
    
    // Reuse the trigger logic
    return await run(event, context);
    
  } catch (error) {
    console.error('❌ ORCHO: Error in automation action:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Panel resolver - Provides data to the frontend panel
 * Matches smart-assign's pattern for native rendering
 */
export const panelResolver = async (req) => {
  console.log('🚀 ORCHO: Panel resolver called');
  console.log('🚀 ORCHO: Request:', JSON.stringify(req, null, 2));
  
  try {
    // Handle function calls from frontend
    // Check for function key in various possible locations (Forge wraps the request)
    const functionKey = req.call?.payload?.call?.functionKey || 
                       req.call?.payload?.functionKey || 
                       req.call?.functionKey;
    
    if (functionKey && functionKey !== 'panel-resolver') {
      console.log(`🚀 ORCHO: Function call detected: ${functionKey}`);
      
      if (functionKey === 'get-risk-assessment') {
        const issueKey = req.context?.extension?.issue?.key;
        if (!issueKey) {
          return { success: false, error: 'No issue key found' };
        }
        
        console.log(`📊 ORCHO: Panel requesting data for ${issueKey}`);
        const assessment = await storage.get(`risk-assessment-${issueKey}`);
        
        if (!assessment) {
          return {
            success: false,
            message: 'No risk assessment available yet. Create a new issue to trigger assessment.',
            issueKey: issueKey
          };
        }
        
        return {
          success: true,
          ...assessment
        };
      }
      
      if (functionKey === 'refresh-assessment') {
        const issueKey = req.context?.extension?.issue?.key;
        if (!issueKey) {
          return { success: false, error: 'No issue key found' };
        }
        
        console.log(`🔄 ORCHO: Manual refresh requested for ${issueKey}`);
        
        // Fetch issue data
        const issueResponse = await api.asApp().requestJira(
          route`/rest/api/3/issue/${issueKey}?expand=renderedFields,names,schema,transitions,operations,editmeta,changelog,attachment`
        );
        
        if (!issueResponse.ok) {
          return {
            success: false,
            error: `Failed to fetch issue: ${issueResponse.status}`
          };
        }
        
        const issueData = await issueResponse.json();
        const parsedTicket = parseTicketInformation(issueData, req.context.cloudId);
        
        // Get attachment filenames (no download)
        const attachments = issueData.fields?.attachment || [];
        const codeFileNames = [];
        
        for (const attachment of attachments) {
          if (isCodeFile(attachment.filename)) {
            codeFileNames.push(attachment.filename);
          }
        }
        
        // Call API
        const hasCodeFiles = codeFileNames.length > 0;
        const apiResult = hasCodeFiles 
          ? await callOrchoRiskAPIWithContext(parsedTicket, codeFileNames)
          : await callOrchoRiskAPIPromptOnly(parsedTicket);
        
        if (apiResult.success) {
          // Store updated assessment
          await storage.set(`risk-assessment-${issueKey}`, {
            ...apiResult,
            issueKey: issueKey,
            assessedAt: new Date().toISOString(),
            hasCodeAttachments: hasCodeFiles,
            attachedFiles: codeFileNames
          });
          
          return {
            success: true,
            ...apiResult
          };
        } else {
          return apiResult;
        }
      }
    }
    
    // Default response for panel rendering - automatically fetch from storage
    const issueKey = req.context?.extension?.issue?.key;
    if (issueKey) {
      console.log(`📊 ORCHO: Panel loading, fetching assessment for ${issueKey}`);
      const assessment = await storage.get(`risk-assessment-${issueKey}`);
      
      if (assessment) {
        return {
          success: true,
          ...assessment
        };
      } else {
        return {
          success: false,
          message: 'No risk assessment available yet. Create a new issue to trigger assessment.',
          issueKey: issueKey
        };
      }
    }
    
    console.log('🚀 ORCHO: Returning default panel response (no issue key)');
    return {
      success: false,
      message: 'No issue key found'
    };
    
  } catch (error) {
    console.error('❌ ORCHO: Error in panel resolver:', error);
    return {
      success: false,
      error: error.message
    };
  }
};