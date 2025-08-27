import express from 'express';
import cors from 'cors';
import { SandboxService } from './sandbox-manager.js';
import { E2BTools } from './tools.js';
import { logger } from './logger.js';

export class APIServer {
  private app = express();
  private sandboxService: SandboxService;
  private e2bTools: E2BTools;

  constructor() {
    this.sandboxService = new SandboxService();
    this.e2bTools = new E2BTools(this.sandboxService);
    this.setupMiddleware();
    this.setupRoutes();
  }

  private setupMiddleware() {
    this.app.use(cors());
    this.app.use(express.json());
  }

  private setupRoutes() {
    // Health check
    this.app.get('/api/health', (req, res) => {
      res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });

    // Get available tools
    this.app.get('/api/tools', (req, res) => {
      const tools = this.e2bTools.getToolDefinitions();
      res.json({ tools });
    });

    // Execute tool (bridge between web UI and MCP server)
    this.app.post('/api/execute-tool', async (req, res) => {
      try {
        const { toolName, args } = req.body;
        
        if (!toolName) {
          return res.status(400).json({ error: 'Tool name is required' });
        }

        logger.info(`API request to execute tool: ${toolName}`);
        
        const result = await this.e2bTools.executeTool(toolName, args);
        res.json(result);
      } catch (error) {
        logger.error('API tool execution failed:', error);
        res.status(500).json({ 
          error: error instanceof Error ? error.message : 'Unknown error' 
        });
      }
    });

    // Student endpoints
    this.app.get('/api/challenges', async (req, res) => {
      try {
        const result = await this.e2bTools.executeTool('get_learning_analytics', {
          user_id: 'system',
          analytics_type: 'challenge'
        });
        res.json(result);
      } catch (error) {
        res.status(500).json({ error: 'Failed to fetch challenges' });
      }
    });

    // Submit solution
    this.app.post('/api/submit-solution', async (req, res) => {
      try {
        const { challengeId, code, language, userId } = req.body;
        
        const result = await this.e2bTools.executeTool('evaluate_solution', {
          challenge_id: challengeId,
          student_code: code,
          language,
          user_id: userId
        });
        
        res.json(result);
      } catch (error) {
        res.status(500).json({ error: 'Failed to evaluate solution' });
      }
    });

    // Get hint
    this.app.post('/api/get-hint', async (req, res) => {
      try {
        const { challengeId, code, hintLevel, userId } = req.body;
        
        const result = await this.e2bTools.executeTool('generate_hint', {
          challenge_id: challengeId,
          student_code: code,
          hint_level: hintLevel,
          user_id: userId
        });
        
        res.json(result);
      } catch (error) {
        res.status(500).json({ error: 'Failed to generate hint' });
      }
    });
  }

  start(port = 3001) {
    this.app.listen(port, () => {
      logger.info(`API Server running on http://localhost:${port}`);
    });
  }

  async shutdown() {
    await this.sandboxService.cleanup();
  }
}

// Start API server if this file is run directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const server = new APIServer();
  server.start();

  process.on('SIGINT', async () => {
    logger.info('API Server shutting down...');
    await server.shutdown();
    process.exit(0);
  });
}