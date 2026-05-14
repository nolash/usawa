// Worker manager
const UsawaWorkerManager = (() => {
  let workers = [];
  let taskQueue = [];
  let activeTasks = new Map();
  let nextTaskId = 1;
  let concurrency = 4; // Default concurrency

  function createWorkerPool(size = concurrency) {
    // Terminate existing workers
    workers.forEach(worker => worker.terminate());
    workers = [];
    
    for (let i = 0; i < size; i++) {
      const worker = new Worker('entry-worker.js');
      worker.onmessage = handleWorkerMessage;
      worker.onerror = handleWorkerError;
      workers.push({
        worker,
        busy: false,
        id: i
      });
    }
    
    console.log(`Created worker pool with ${size} workers`);
  }

  function handleWorkerMessage(e) {
    const { taskId, type, data, error } = e.data;
    const task = activeTasks.get(taskId);
    
    if (!task) return;
    
    // Mark worker as available
    const workerInfo = workers.find(w => w.worker === e.target);
    if (workerInfo) workerInfo.busy = false;
    
    switch (type) {
      case 'ENTRY_FETCHED':
        task.resolve(data);
        break;
      case 'ERROR':
        task.reject(new Error(error));
        break;
      case 'INIT_COMPLETE':
        // Worker initialized successfully
        break;
    }
    
    activeTasks.delete(taskId);
    processTaskQueue();
  }

  function handleWorkerError(error) {
    console.error('Worker error:', error);
    // Find and reject any tasks assigned to this worker
    const workerInfo = workers.find(w => w.worker === error.target);
    if (workerInfo) {
      workerInfo.busy = false;
      processTaskQueue();
    }
  }

  function processTaskQueue() {
    while (taskQueue.length > 0) {
      const availableWorker = workers.find(w => !w.busy);
      if (!availableWorker) break;
      
      const task = taskQueue.shift();
      availableWorker.busy = true;
      
      activeTasks.set(task.taskId, task);
      availableWorker.worker.postMessage({
        type: task.type,
        data: task.data,
        taskId: task.taskId
      });
    }
  }

  function queueTask(type, data) {
    return new Promise((resolve, reject) => {
      const taskId = nextTaskId++;
      const task = {
        taskId,
        type,
        data,
        resolve,
        reject
      };
      
      taskQueue.push(task);
      processTaskQueue();
    });
  }

  async function fetchEntryParallel(digest, sources) {
    return queueTask('FETCH_ENTRY', {
      digest,
      sources
    });
  }

  function setConcurrency(newConcurrency) {
    concurrency = Math.max(1, Math.min(32, newConcurrency));
    createWorkerPool(concurrency);
  }

  function getConcurrency() {
    return concurrency;
  }

  function getStats() {
    return {
      totalWorkers: workers.length,
      busyWorkers: workers.filter(w => w.busy).length,
      queuedTasks: taskQueue.length,
      activeTasks: activeTasks.size,
      concurrency
    };
  }

  // Initialize with default settings
  createWorkerPool();

  return {
    fetchEntryParallel,
    setConcurrency,
    getConcurrency,
    getStats,
    createWorkerPool
  };
})();