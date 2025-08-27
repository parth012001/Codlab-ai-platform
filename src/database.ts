import sqlite3 from 'sqlite3';
import { promisify } from 'util';
import { logger } from './logger.js';

// Type definitions for better type safety
interface Challenge {
  id: string;
  title: string;
  description: string;
  difficulty: string;
  language: string;
  test_cases: any[];
  starter_code?: string;
  created_at?: Date;
}

export default class Database {
  private db: sqlite3.Database;
  private initialized = false;

  constructor() {
    this.db = new sqlite3.Database('./database/codelab.db');
    this.initializeDatabase();
  }

  private async initializeDatabase(): Promise<void> {
    if (this.initialized) return;

    const runAsync = promisify(this.db.run.bind(this.db));

    try {
      // Users table
      await runAsync(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          role TEXT DEFAULT 'student',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Challenges table
      await runAsync(`
        CREATE TABLE IF NOT EXISTS challenges (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL,
          difficulty TEXT NOT NULL,
          language TEXT NOT NULL,
          test_cases TEXT NOT NULL,
          starter_code TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Submissions table
      await runAsync(`
        CREATE TABLE IF NOT EXISTS submissions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id TEXT NOT NULL,
          challenge_id TEXT NOT NULL,
          code TEXT NOT NULL,
          score INTEGER NOT NULL,
          test_results TEXT NOT NULL,
          submission_time DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users (id),
          FOREIGN KEY (challenge_id) REFERENCES challenges (id)
        )
      `);

      // Progress tracking table
      await runAsync(`
        CREATE TABLE IF NOT EXISTS progress (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id TEXT NOT NULL,
          action TEXT NOT NULL,
          challenge_id TEXT,
          metadata TEXT,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users (id)
        )
      `);

      // Interviews table
      await runAsync(`
        CREATE TABLE IF NOT EXISTS interviews (
          id TEXT PRIMARY KEY,
          candidate_id TEXT NOT NULL,
          interview_type TEXT NOT NULL,
          difficulty TEXT NOT NULL,
          duration_minutes INTEGER NOT NULL,
          questions TEXT NOT NULL,
          status TEXT DEFAULT 'started',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (candidate_id) REFERENCES users (id)
        )
      `);

      // Insert sample challenges
      await this.insertSampleData();

      this.initialized = true;
      logger.info('Database initialized successfully');
    } catch (error) {
      logger.error('Database initialization failed:', error);
      throw error;
    }
  }

  private async insertSampleData(): Promise<void> {
    const getAsync = promisify(this.db.get.bind(this.db));
    const runAsync = promisify(this.db.run.bind(this.db));

    // Check if sample data already exists
    const existingChallenge = await getAsync('SELECT id FROM challenges LIMIT 1');
    if (existingChallenge) return;

    const sampleChallenges = [
      {
        id: 'challenge-1-reverse-string',
        title: 'Reverse a String',
        description: 'Write a function that takes a string as input and returns the string reversed.',
        difficulty: 'beginner',
        language: 'python',
        test_cases: JSON.stringify([
          { input: '"hello"', expected_output: 'olleh', is_hidden: false },
          { input: '"world"', expected_output: 'dlrow', is_hidden: false },
          { input: '""', expected_output: '', is_hidden: true }
        ]),
        starter_code: 'def main(input_str):\n    # Your code here\n    pass'
      },
      {
        id: 'challenge-2-fibonacci',
        title: 'Fibonacci Sequence',
        description: 'Write a function that returns the nth number in the Fibonacci sequence.',
        difficulty: 'intermediate',
        language: 'python',
        test_cases: JSON.stringify([
          { input: '5', expected_output: '5', is_hidden: false },
          { input: '10', expected_output: '55', is_hidden: false },
          { input: '1', expected_output: '1', is_hidden: true }
        ]),
        starter_code: 'def main(n):\n    # Your code here\n    pass'
      },
      {
        id: 'challenge-3-sum-array',
        title: 'Sum Array Elements',
        description: 'Write a function that calculates the sum of all elements in an array.',
        difficulty: 'beginner',
        language: 'javascript',
        test_cases: JSON.stringify([
          { input: '[1, 2, 3, 4, 5]', expected_output: '15', is_hidden: false },
          { input: '[10, -2, 5]', expected_output: '13', is_hidden: false },
          { input: '[]', expected_output: '0', is_hidden: true }
        ]),
        starter_code: 'function main(arr) {\n    // Your code here\n}'
      }
    ];

    for (const challenge of sampleChallenges) {
      await (runAsync as any)(`
        INSERT INTO challenges (id, title, description, difficulty, language, test_cases, starter_code)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [
        challenge.id,
        challenge.title,
        challenge.description,
        challenge.difficulty,
        challenge.language,
        challenge.test_cases,
        challenge.starter_code
      ]);
    }

    logger.info('Sample challenges inserted');
  }

  async getChallenge(id: string): Promise<any | null> {
    const getAsync = promisify(this.db.get.bind(this.db)) as any;
    
    const challenge = await getAsync('SELECT * FROM challenges WHERE id = ?', [id]);
    if (!challenge) return null;

    return {
      ...challenge,
      test_cases: JSON.parse((challenge as any).test_cases)
    };
  }

  async saveChallenge(challenge: any): Promise<void> {
    const runAsync = promisify(this.db.run.bind(this.db)) as any;
    
    await runAsync(`
      INSERT INTO challenges (id, title, description, difficulty, language, test_cases, starter_code)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [
      challenge.id,
      challenge.title,
      challenge.description,
      challenge.difficulty,
      challenge.language,
      JSON.stringify(challenge.test_cases),
      challenge.starter_code || ''
    ]);
  }

  async recordSubmission(submission: any): Promise<void> {
    const runAsync = promisify(this.db.run.bind(this.db)) as any;
    
    await runAsync(`
      INSERT INTO submissions (user_id, challenge_id, code, score, test_results)
      VALUES (?, ?, ?, ?, ?)
    `, [
      submission.user_id,
      submission.challenge_id,
      submission.code,
      submission.score,
      JSON.stringify(submission.test_results)
    ]);
  }

  async recordProgress(progress: any): Promise<void> {
    const runAsync = promisify(this.db.run.bind(this.db)) as any;
    
    await runAsync(`
      INSERT INTO progress (user_id, action, challenge_id, metadata)
      VALUES (?, ?, ?, ?)
    `, [
      progress.user_id,
      progress.action,
      progress.challenge_id || null,
      JSON.stringify(progress.metadata || {})
    ]);
  }

  async saveInterview(interview: any): Promise<void> {
    const runAsync = promisify(this.db.run.bind(this.db)) as any;
    
    await runAsync(`
      INSERT INTO interviews (id, candidate_id, interview_type, difficulty, duration_minutes, questions, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [
      interview.id,
      interview.candidate_id,
      interview.interview_type,
      interview.difficulty,
      interview.duration_minutes,
      JSON.stringify(interview.questions),
      interview.status
    ]);
  }

  async getAnalytics(params: any): Promise<any> {
    const { user_id, analytics_type, time_period, target_id } = params;
    const allAsync = promisify(this.db.all.bind(this.db)) as any;
    
    let query = '';
    let queryParams: any[] = [];

    switch (analytics_type) {
      case 'personal':
        query = `
          SELECT 
            COUNT(DISTINCT challenge_id) as challenges_attempted,
            AVG(score) as average_score,
            COUNT(*) as total_submissions
          FROM submissions 
          WHERE user_id = ?
        `;
        queryParams = [user_id];
        break;
        
      case 'challenge':
        query = `
          SELECT 
            challenge_id,
            COUNT(*) as attempts,
            AVG(score) as average_score,
            MAX(score) as best_score
          FROM submissions 
          WHERE challenge_id = ?
          GROUP BY challenge_id
        `;
        queryParams = [target_id];
        break;
        
      default:
        query = 'SELECT COUNT(*) as total_users FROM users';
        break;
    }

    const results = await allAsync(query, queryParams);
    return results;
  }

  async getAllChallenges(): Promise<any[]> {
    const allAsync = promisify(this.db.all.bind(this.db)) as any;
    
    const challenges = await allAsync('SELECT * FROM challenges ORDER BY difficulty, created_at');
    
    return (challenges as any[]).map((challenge: any) => ({
      ...challenge,
      test_cases: JSON.parse(challenge.test_cases)
    }));
  }

  async close(): Promise<void> {
    const closeAsync = promisify(this.db.close.bind(this.db));
    await closeAsync();
  }
}