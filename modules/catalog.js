/* Indexed, read-only catalog access. No DOM or persistence dependencies. */
window.Waraqa = window.Waraqa || {};
Waraqa.Catalog = class {
  constructor(data) {
    this.data = data;
    this.byId = new Map(data.files.map(file => [file.id, file]));
    this.byTopic = new Map(data.topics.map(topic => [topic.id, []]));
    this.byPath = new Map();
    for (const file of data.files) {
      if (!this.byTopic.has(file.topicId)) this.byTopic.set(file.topicId, []);
      this.byTopic.get(file.topicId).push(file);
      this.byPath.set(file.path.split('/').map(encodeURIComponent).join('/'), file);
    }
  }
  files(topicId) { return topicId ? (this.byTopic.get(topicId) || []) : this.data.files; }
  file(id) { return this.byId.get(id); }
  recent(ids, limit = 6) { return ids.map(id => this.byId.get(id)).filter(Boolean).slice(0, limit); }
};
