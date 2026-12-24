import { useEffect, useState } from 'react';
import ChatInterface from './ChatInterface';
import CommandInput from './CommandInput';

const BotSimulator = () => {
  const [messages, setMessages] = useState([
    {
      id: 1,
      type: 'bot',
      content: 'Welcome to the ZR Eats Bot Simulator! 🤖\n⚠️ This is a demonstration only — do NOT enter real card numbers, CVVs, or personal emails.\nTry commands like `/fusion_assist`, `/wool_order`, or `/payments`.\nTurn on **Demo admin** at the top to try the ones marked (Admin).',
      timestamp: null,
    }
  ]);
  // The page is built ahead of time, so the welcome is only stamped once it is open.
  useEffect(() => {
    setMessages(now => now.map(m => m.timestamp ? m : { ...m, timestamp: new Date() }));
  }, []);
  const [isTyping, setIsTyping] = useState(false);
  const [demoAdmin, setDemoAdmin] = useState(false);
  const [showPoolStatus, setShowPoolStatus] = useState(false);
  // Obviously-fake placeholder values. Do not seed the UI with strings that
  // look like real PANs/CVVs or personal emails.
  const [pools, setPools] = useState({
    cards: ['TEST-CARD-0001,000', 'TEST-CARD-0002,000'],
    emails: {
      main: ['demo-main-1@example.test', 'demo-main-2@example.test'],
      pump_20off25: ['demo-pump20-1@example.test', 'demo-pump20-2@example.test'],
      pump_25off: ['demo-pump25-1@example.test']
    }
  });

  const handleButtonClick = async (action, button) => {
    setIsTyping(true);

    try {
      const response = await fetch('/api/bot-simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: action, params: {}, pools, demoAdmin })
      });

      const result = await response.json();

      // Add bot response
      const botMessage = {
        id: Date.now() + 1,
        type: 'bot',
        content: result.response,
        embed: result.embed,
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, botMessage]);

      // Update pools if changed
      if (result.updatedPools) {
        setPools(result.updatedPools);
      }

    } catch (error) {
      const errorMessage = {
        id: Date.now() + 1,
        type: 'bot',
        content: '❌ Error processing button click. Please try again.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    }

    setIsTyping(false);
  };

  const simulateCommand = async (command, params = {}) => {
    // Format the full command with parameters for display
    let fullCommand = command;
    if (Object.keys(params).length > 0) {
      const paramString = Object.entries(params)
        .map(([key, value]) => {
          // Handle file objects specially
          if (key === 'file' && value && typeof value === 'object' && value.name) {
            return `${key}:${value.name}`;
          }
          return `${key}:${value}`;
        })
        .join(' ');
      fullCommand = `${command} ${paramString}`;
    }

    // Add user message with full command
    const userMessage = {
      id: Date.now(),
      type: 'user',
      content: fullCommand,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, userMessage]);

    // Show typing indicator
    setIsTyping(true);
    
    // Simulate processing delay
    await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 1000));
    
    try {
      const response = await fetch('/api/bot-simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command, params, pools, demoAdmin })
      });
      
      const result = await response.json();
      
      // Add bot response
      const botMessage = {
        id: Date.now() + 1,
        type: 'bot',
        content: result.response,
        embed: result.embed,
        timestamp: new Date(),
      };
      
      setMessages(prev => [...prev, botMessage]);
      
      // Update pools if changed
      if (result.updatedPools) {
        setPools(result.updatedPools);
      }
      
    } catch (error) {
      const errorMessage = {
        id: Date.now() + 1,
        type: 'bot',
        content: '❌ Error processing command. Please try again.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    }
    
    setIsTyping(false);
  };

  return (
    <div className="w-full max-w-7xl mx-auto p-2 sm:p-4">
      <div className="bg-gray-800 rounded-lg shadow-2xl overflow-hidden h-[80vh] max-h-[800px] flex flex-col">
        {/* Header */}
        <div className="bg-gray-900 p-3 sm:p-4 border-b border-gray-700 flex-shrink-0">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 bg-blue-600 rounded-full flex items-center justify-center text-lg sm:text-xl">
              🤖
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-white font-semibold text-sm sm:text-base md:text-lg truncate">
                ZR Eats Bot Simulator
              </h2>
              <p className="text-gray-400 text-xs sm:text-sm truncate">
                Interactive Discord Bot Demo
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={demoAdmin}
              onClick={() => setDemoAdmin(!demoAdmin)}
              className="flex items-center gap-2 flex-shrink-0 min-h-[44px] text-gray-200 text-xs sm:text-sm"
            >
              Demo admin
              <span className={`w-10 h-6 rounded-full p-1 transition-colors ${demoAdmin ? 'bg-blue-600' : 'bg-gray-600'}`}>
                <span className={`block w-4 h-4 rounded-full bg-white transition-transform ${demoAdmin ? 'translate-x-4' : ''}`} />
              </span>
            </button>
          </div>
        </div>

        {/* Chat Area - Fixed Height */}
        <div className="flex flex-row flex-1 min-h-0 overflow-hidden">
          {/* Main Chat - Full width on mobile, shared on desktop */}
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <ChatInterface messages={messages} isTyping={isTyping} onButtonClick={handleButtonClick} />
            <CommandInput onCommand={simulateCommand} isProcessing={isTyping} />
          </div>

          {/* Desktop Sidebar - Pool Status */}
          <div className="hidden lg:flex w-56 xl:w-64 bg-gray-750 border-l border-gray-700 p-4 flex-shrink-0 max-h-full overflow-y-auto">
            <div className="w-full">
              <h3 className="text-white font-semibold mb-3 text-base">
                Pool Status
              </h3>
              <div className="space-y-3">
                <div>
                  <p className="text-gray-400 text-sm">
                    Cards: {pools.cards.length}
                  </p>
                  <div className="bg-gray-800 rounded p-2 text-xs text-gray-300 mt-1 overflow-hidden">
                    {pools.cards.slice(0, 2).map((card, i) => (
                      <div key={i} className="font-bold truncate">
                        ****{card.split(',')[0].slice(-4)}
                      </div>
                    ))}
                    {pools.cards.length > 2 && (
                      <div className="text-gray-500">
                        +{pools.cards.length - 2} more
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-gray-400 text-sm">
                    Email Pools:
                  </p>
                  <div className="bg-gray-800 rounded p-2 text-xs text-gray-300 mt-1 overflow-hidden space-y-1">
                    {Object.entries(pools.emails).map(([poolName, emailArray]) => (
                      <div key={poolName}>
                        <div className="text-gray-400 font-semibold">
                          {poolName}: {emailArray.length}
                        </div>
                        {emailArray.slice(0, 1).map((email, i) => (
                          <div key={i} className="truncate text-gray-300 ml-2" title={email}>
                            {email}
                          </div>
                        ))}
                        {emailArray.length > 1 && (
                          <div className="text-gray-500 ml-2">
                            +{emailArray.length - 1} more
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Pool Status - Bottom Accordion */}
        <div className="lg:hidden flex-shrink-0">
          <button
            onClick={() => setShowPoolStatus(!showPoolStatus)}
            className="w-full flex items-center justify-between p-3 bg-gray-800 border-t border-gray-700 text-white hover:bg-gray-700 transition-colors"
          >
            <span className="text-sm font-medium">
              Pool Status (Cards: {pools.cards.length}, Emails: {Object.values(pools.emails).reduce((sum, arr) => sum + arr.length, 0)})
            </span>
            <svg
              className={`w-4 h-4 transition-transform duration-200 ${showPoolStatus ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {/* Mobile Pool Status Content - Expands downward */}
          <div className={`overflow-hidden transition-all duration-300 ${showPoolStatus ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}>
            <div className="p-3 bg-gray-750 border-t border-gray-700">
              <div className="space-y-3">
                <div>
                  <p className="text-gray-400 text-xs">
                    Cards: {pools.cards.length}
                  </p>
                  <div className="bg-gray-800 rounded p-2 text-xs text-gray-300 mt-1 overflow-hidden">
                    {pools.cards.slice(0, 2).map((card, i) => (
                      <div key={i} className="font-bold truncate">
                        ****{card.split(',')[0].slice(-4)}
                      </div>
                    ))}
                    {pools.cards.length > 2 && (
                      <div className="text-gray-500">
                        +{pools.cards.length - 2} more
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-gray-400 text-xs">
                    Email Pools:
                  </p>
                  <div className="bg-gray-800 rounded p-2 text-xs text-gray-300 mt-1 overflow-hidden space-y-1">
                    {Object.entries(pools.emails).map(([poolName, emailArray]) => (
                      <div key={poolName}>
                        <div className="text-gray-400 font-semibold">
                          {poolName}: {emailArray.length}
                        </div>
                        {emailArray.slice(0, 1).map((email, i) => (
                          <div key={i} className="truncate text-gray-300 ml-2" title={email}>
                            {email}
                          </div>
                        ))}
                        {emailArray.length > 1 && (
                          <div className="text-gray-500 ml-2">
                            +{emailArray.length - 1} more
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BotSimulator;