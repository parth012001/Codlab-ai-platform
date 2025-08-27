import { CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js';
import { SandboxService } from './sandbox-manager.js';
import { logger } from './logger.js';
import { SecurityValidator } from './security.js';
import { v4 as uuidv4 } from 'uuid';
import Database from './database.js';

export class LearningTools {
  private db: Database;

  constructor(private sandboxService: SandboxService) {
    this.db = new Database();
  }

  getToolDefinitions(): Tool[] {
    return [
      {
        name: 'evaluate_solution',
        description: 'Evaluate a student\'s code solution against test cases and provide feedback',
        inputSchema: {
          type: 'object',
          properties: {
            challenge_id: {
              type: 'string',
              description: 'ID of the coding challenge'
            },
            student_code: {
              type: 'string',
              description: 'Student\'s solution code'
            },
            language: {
              type: 'string',
              enum: ['python', 'javascript'],
              description: 'Programming language of the solution'
            },
            user_id: {
              type: 'string',
              description: 'ID of the student submitting the solution'
            }
          },
          required: ['challenge_id', 'student_code', 'language', 'user_id']
        }
      },
      {
        name: 'generate_hint',
        description: 'Generate a progressive hint for a coding challenge based on student\'s current progress',
        inputSchema: {
          type: 'object',
          properties: {
            challenge_id: {
              type: 'string',
              description: 'ID of the coding challenge'
            },
            student_code: {
              type: 'string',
              description: 'Student\'s current code attempt'
            },
            hint_level: {
              type: 'number',
              description: 'Hint level (1=subtle, 2=moderate, 3=direct)',
              minimum: 1,
              maximum: 3
            },
            user_id: {
              type: 'string',
              description: 'ID of the student requesting hint'
            }
          },
          required: ['challenge_id', 'student_code', 'hint_level', 'user_id']
        }
      },
      {
        name: 'create_challenge',
        description: 'Create a new coding challenge with test cases',
        inputSchema: {
          type: 'object',
          properties: {
            title: {
              type: 'string',
              description: 'Title of the coding challenge'
            },
            description: {
              type: 'string',
              description: 'Problem description and requirements'
            },
            difficulty: {
              type: 'string',
              enum: ['beginner', 'intermediate', 'advanced'],
              description: 'Difficulty level of the challenge'
            },
            language: {
              type: 'string',
              enum: ['python', 'javascript'],
              description: 'Programming language for the challenge'
            },
            test_cases: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  input: { type: 'string' },
                  expected_output: { type: 'string' },
                  is_hidden: { type: 'boolean' }
                }
              },
              description: 'Test cases for the challenge'
            },
            starter_code: {
              type: 'string',
              description: 'Optional starter code template'
            }
          },
          required: ['title', 'description', 'difficulty', 'language', 'test_cases']
        }
      },
      {
        name: 'track_progress',
        description: 'Track and analyze student learning progress',
        inputSchema: {
          type: 'object',
          properties: {
            user_id: {
              type: 'string',
              description: 'ID of the student'
            },
            action: {
              type: 'string',
              enum: ['attempt', 'complete', 'hint_used', 'time_spent'],
              description: 'Type of progress action to track'
            },
            challenge_id: {
              type: 'string',
              description: 'ID of the challenge (if applicable)'
            },
            metadata: {
              type: 'object',
              description: 'Additional metadata for the action'
            }
          },
          required: ['user_id', 'action']
        }
      },
      {
        name: 'conduct_interview',
        description: 'Conduct an automated technical interview session',
        inputSchema: {
          type: 'object',
          properties: {
            candidate_id: {
              type: 'string',
              description: 'ID of the interview candidate'
            },
            interview_type: {
              type: 'string',
              enum: ['technical', 'algorithmic', 'system_design'],
              description: 'Type of interview to conduct'
            },
            difficulty: {
              type: 'string',
              enum: ['junior', 'mid', 'senior'],
              description: 'Difficulty level based on candidate experience'
            },
            duration_minutes: {
              type: 'number',
              description: 'Interview duration in minutes',
              minimum: 15,
              maximum: 120
            }
          },
          required: ['candidate_id', 'interview_type', 'difficulty']
        }
      },
      {
        name: 'get_learning_analytics',
        description: 'Get detailed learning analytics and insights for students or instructors',
        inputSchema: {
          type: 'object',
          properties: {
            user_id: {
              type: 'string',
              description: 'ID of the user (student or instructor)'
            },
            analytics_type: {
              type: 'string',
              enum: ['personal', 'class', 'challenge'],
              description: 'Type of analytics to retrieve'
            },
            time_period: {
              type: 'string',
              enum: ['day', 'week', 'month', 'all'],
              description: 'Time period for analytics'
            },
            target_id: {
              type: 'string',
              description: 'Optional: specific challenge or class ID'
            }
          },
          required: ['user_id', 'analytics_type']
        }
      }
    ];
  }

  async executeTool(name: string, args: any): Promise<CallToolResult> {
    try {
      switch (name) {
        case 'evaluate_solution':
          return await this.evaluateSolution(args);
        case 'generate_hint':
          return await this.generateHint(args);
        case 'create_challenge':
          return await this.createChallenge(args);
        case 'track_progress':
          return await this.trackProgress(args);
        case 'conduct_interview':
          return await this.conductInterview(args);
        case 'get_learning_analytics':
          return await this.getLearningAnalytics(args);
        default:
          throw new Error(`Unknown learning tool: ${name}`);
      }
    } catch (error) {
      logger.error(`Learning tool execution failed for ${name}:`, error);
      return {
        content: [{
          type: 'text',
          text: `Error: ${error instanceof Error ? error.message : 'Unknown error occurred'}`
        }],
        isError: true
      };
    }
  }

  private async evaluateSolution(args: any): Promise<CallToolResult> {
    const { challenge_id, student_code, language, user_id } = args;
    
    logger.info(`Evaluating solution for challenge ${challenge_id} by user ${user_id}`);
    
    // Get challenge details from database
    const challenge = await this.db.getChallenge(challenge_id);
    if (!challenge) {
      throw new Error(`Challenge ${challenge_id} not found`);
    }

    // Security validation
    const validation = SecurityValidator.validateCode(student_code, language);
    if (!validation.isValid) {
      return {
        content: [{
          type: 'text',
          text: `Security validation failed: ${validation.reason}`
        }],
        isError: true
      };
    }

    const sandbox = await this.sandboxService.getOrCreateSandbox(language);
    let totalScore = 0;
    let testResults = [];

    try {
      // Run each test case
      for (const [index, testCase] of challenge.test_cases.entries()) {
        const testCode = this.buildTestCode(student_code, testCase, language);
        const result = await sandbox.sandbox.runCode(testCode);
        
        const passed = this.evaluateTestResult(result, testCase.expected_output);
        testResults.push({
          test_number: index + 1,
          passed,
          input: testCase.input,
          expected: testCase.expected_output,
          actual: result.logs?.stdout?.join('') || '',
          hidden: testCase.is_hidden
        });

        if (passed) totalScore += 1;
      }

      const score = Math.round((totalScore / challenge.test_cases.length) * 100);
      const feedback = this.generateFeedback(testResults, score);

      // Track progress
      await this.db.recordSubmission({
        user_id,
        challenge_id,
        code: student_code,
        score,
        test_results: testResults,
        submission_time: new Date()
      });

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            score,
            total_tests: challenge.test_cases.length,
            passed_tests: totalScore,
            feedback,
            test_results: testResults.filter(t => !t.hidden) // Don't show hidden test details
          }, null, 2)
        }]
      };

    } catch (error) {
      logger.error('Solution evaluation failed:', error);
      return {
        content: [{
          type: 'text',
          text: `Evaluation failed: ${error instanceof Error ? error.message : 'Unknown error'}`
        }],
        isError: true
      };
    }
  }

  private async generateHint(args: any): Promise<CallToolResult> {
    const { challenge_id, student_code, hint_level, user_id } = args;
    
    logger.info(`Generating hint level ${hint_level} for challenge ${challenge_id}`);

    const challenge = await this.db.getChallenge(challenge_id);
    if (!challenge) {
      throw new Error(`Challenge ${challenge_id} not found`);
    }

    // Analyze student's code to understand what they're missing
    const codeAnalysis = await this.analyzeStudentCode(student_code, challenge);
    
    let hint = '';
    switch (hint_level) {
      case 1: // Subtle hint
        hint = this.generateSubtleHint(codeAnalysis, challenge);
        break;
      case 2: // Moderate hint  
        hint = this.generateModerateHint(codeAnalysis, challenge);
        break;
      case 3: // Direct hint
        hint = this.generateDirectHint(codeAnalysis, challenge);
        break;
    }

    // Track hint usage
    await this.db.recordProgress({
      user_id,
      action: 'hint_used',
      challenge_id,
      metadata: { hint_level, hint }
    });

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          hint,
          hint_level,
          remaining_hints: 3 - hint_level
        }, null, 2)
      }]
    };
  }

  private async createChallenge(args: any): Promise<CallToolResult> {
    const { title, description, difficulty, language, test_cases, starter_code } = args;
    
    const challengeId = uuidv4();
    
    const challenge = {
      id: challengeId,
      title,
      description,
      difficulty,
      language,
      test_cases,
      starter_code: starter_code || '',
      created_at: new Date()
    };

    await this.db.saveChallenge(challenge);
    
    logger.info(`Created new challenge: ${challengeId}`);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          challenge_id: challengeId,
          title,
          difficulty,
          language,
          test_count: test_cases.length
        }, null, 2)
      }]
    };
  }

  private async trackProgress(args: any): Promise<CallToolResult> {
    const { user_id, action, challenge_id, metadata } = args;
    
    await this.db.recordProgress({
      user_id,
      action,
      challenge_id,
      metadata,
      timestamp: new Date()
    });

    logger.info(`Tracked progress: ${action} for user ${user_id}`);

    return {
      content: [{
        type: 'text',
        text: `Progress tracked: ${action}`
      }]
    };
  }

  private async conductInterview(args: any): Promise<CallToolResult> {
    const { candidate_id, interview_type, difficulty, duration_minutes = 60 } = args;
    
    // Create interview session
    const interviewId = uuidv4();
    const questions = await this.generateInterviewQuestions(interview_type, difficulty);
    
    const interview = {
      id: interviewId,
      candidate_id,
      interview_type,
      difficulty,
      duration_minutes,
      questions,
      status: 'started',
      created_at: new Date()
    };

    await this.db.saveInterview(interview);
    
    logger.info(`Started interview ${interviewId} for candidate ${candidate_id}`);

    return {
      content: [{
        type: 'text',
        text: JSON.stringify({
          interview_id: interviewId,
          questions: questions.slice(0, 1), // Start with first question
          total_questions: questions.length,
          duration_minutes
        }, null, 2)
      }]
    };
  }

  private async getLearningAnalytics(args: any): Promise<CallToolResult> {
    const { user_id, analytics_type, time_period = 'week', target_id } = args;
    
    const analytics = await this.db.getAnalytics({
      user_id,
      analytics_type,
      time_period,
      target_id
    });

    return {
      content: [{
        type: 'text',
        text: JSON.stringify(analytics, null, 2)
      }]
    };
  }

  // Helper methods
  private buildTestCode(studentCode: string, testCase: any, language: string): string {
    if (language === 'python') {
      return `${studentCode}\n\n# Test case\ninput_data = """${testCase.input}"""\nprint(main(input_data))`;
    } else {
      return `${studentCode}\n\n// Test case\nconst inputData = \`${testCase.input}\`;\nconsole.log(main(inputData));`;
    }
  }

  private evaluateTestResult(result: any, expectedOutput: string): boolean {
    const actualOutput = result.logs?.stdout?.join('').trim() || '';
    return actualOutput === expectedOutput.trim();
  }

  private generateFeedback(testResults: any[], score: number): string {
    if (score >= 90) return "Excellent work! Your solution is correct and efficient.";
    if (score >= 70) return "Good job! Most test cases pass. Check edge cases.";
    if (score >= 50) return "You're on the right track. Review your logic and test cases.";
    return "Keep trying! Consider the problem requirements more carefully.";
  }

  private async analyzeStudentCode(code: string, challenge: any): Promise<any> {
    // Basic code analysis - in production, this would be more sophisticated
    return {
      has_main_function: code.includes('def main') || code.includes('function main'),
      uses_loops: /for|while/.test(code),
      uses_conditionals: /if/.test(code),
      length: code.length,
      complexity: code.split('\n').length
    };
  }

  private generateSubtleHint(analysis: any, challenge: any): string {
    return "Think about the problem step by step. What's the most important part to solve first?";
  }

  private generateModerateHint(analysis: any, challenge: any): string {
    if (!analysis.has_main_function) {
      return "Make sure you have a main function that processes the input correctly.";
    }
    return "Check your logic for handling different input cases.";
  }

  private generateDirectHint(analysis: any, challenge: any): string {
    return `Here's a code snippet to help: \n\`\`\`\nif condition:\n    # Handle this case\nelse:\n    # Handle other cases\n\`\`\``;
  }

  private async generateInterviewQuestions(type: string, difficulty: string): Promise<any[]> {
    // Mock questions - in production, these would come from a curated database
    return [
      {
        id: uuidv4(),
        question: "Implement a function to reverse a string",
        difficulty,
        type,
        time_limit: 15
      }
    ];
  }
}