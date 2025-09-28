import { useState, useRef, useEffect } from 'react';

interface SearchResult {
    documents: string[][];
    metadatas: Array<Array<Record<string, any>>>;
    distances: number[][];
    ids: string[][];
}

interface AskResult {
    answer: string;
    sources: Array<{
        document: string;
        similarity: string;
        snippet: string;
    }>;
    question: string;
}

export default function SearchInterface() {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<SearchResult | null>(null);
    const [loading, setLoading] = useState(false);
    const [indexText, setIndexText] = useState('');
    const [indexing, setIndexing] = useState(false);

    // New states for document upload and AI answers
    const [uploading, setUploading] = useState(false);
    const [question, setQuestion] = useState('');
    const [answer, setAnswer] = useState<AskResult | null>(null);
    const [askingQuestion, setAskingQuestion] = useState(false);
    const [uploadStatus, setUploadStatus] = useState<string>('');
    const [systemStatus, setSystemStatus] = useState<string>('🔄 Checking system status...');
    const fileInputRef = useRef<HTMLInputElement>(null);

    const checkSystemStatus = async () => {
        try {
            setSystemStatus('🔄 Checking system status...');

            // Test Ollama connection
            const ollamaResponse = await fetch('http://localhost:11434/api/tags');
            const ollamaOk = ollamaResponse.ok;

            // Test Qdrant connection
            const qdrantResponse = await fetch('http://localhost:6333/collections');
            const qdrantOk = qdrantResponse.ok;

            if (ollamaOk && qdrantOk) {
                setSystemStatus('✅ All systems operational');
            } else if (!ollamaOk && !qdrantOk) {
                setSystemStatus('❌ Ollama and Qdrant not running');
            } else if (!ollamaOk) {
                setSystemStatus('❌ Ollama not running (start with: ollama serve)');
            } else {
                setSystemStatus('❌ Qdrant not running (start with Docker)');
            }
        } catch (error) {
            setSystemStatus('❌ Cannot connect to services');
        }
    };

    // Check system status on component mount
    useEffect(() => {
        checkSystemStatus();
    }, []);

    const handleSearch = async () => {
        if (!query.trim()) return;

        setLoading(true);
        try {
            const response = await fetch('/api/search', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query, limit: 5 }),
            });

            const data = await response.json();
            setResults(data.results);
        } catch (error) {
            console.error('Search error:', error);
            alert('Search failed: ' + error);
        } finally {
            setLoading(false);
        }
    };

    const handleIndexDocument = async () => {
        if (!indexText.trim()) return;

        setIndexing(true);
        try {
            const response = await fetch('/api/index-document', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    text: indexText,
                    metadata: {
                        title: `Manual Entry ${Date.now()}`,
                        indexed_at: new Date().toISOString()
                    },
                }),
            });

            const data = await response.json();
            if (data.success) {
                alert('Document indexed successfully!');
                setIndexText('');
            } else {
                alert('Indexing failed: ' + data.error);
            }
        } catch (error) {
            console.error('Indexing error:', error);
            alert('Indexing failed: ' + error);
        } finally {
            setIndexing(false);
        }
    };

    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        // Check file size (10MB limit)
        if (file.size > 10 * 1024 * 1024) {
            alert('File size must be less than 10MB');
            return;
        }

        // Check file type
        const allowedTypes = ['application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
        if (!allowedTypes.includes(file.type) && !file.name.match(/\.(pdf|txt|docx)$/i)) {
            alert('Please upload a PDF, TXT, or DOCX file');
            return;
        }

        setUploading(true);
        setUploadStatus('📤 Uploading file...');

        try {
            const formData = new FormData();
            formData.append('document', file);

            const response = await fetch('/api/upload-document', {
                method: 'POST',
                body: formData,
            });

            const data = await response.json();

            if (data.success) {
                setUploadStatus(`✅ Success! Processed ${data.document.chunksProcessed}/${data.document.totalChunks} chunks with ${data.document.embeddingSize}D embeddings`);

                let message = `✅ Success!\n\nDocument: "${data.document.title}"\nProcessed: ${data.document.chunksProcessed}/${data.document.totalChunks} chunks\nEmbedding size: ${data.document.embeddingSize}D\n\nYou can now ask questions about this document!`;

                if (data.warnings) {
                    message += `\n\n⚠️ Warning: ${data.warnings}`;
                }

                alert(message);
            } else {
                setUploadStatus(`❌ Upload failed: ${data.error}`);

                let errorMessage = 'Upload failed: ' + data.error;

                if (data.details) {
                    errorMessage += '\n\nDetails: ' + data.details;
                }

                if (data.suggestions) {
                    errorMessage += '\n\nSuggestions:\n' + data.suggestions.map((s: string) => '• ' + s).join('\n');
                }

                alert(errorMessage);
            }
        } catch (error) {
            console.error('Upload error:', error);
            setUploadStatus('❌ Upload failed: Network error');
            alert('Upload failed: ' + error);
        } finally {
            setUploading(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const handleAskQuestion = async () => {
        if (!question.trim()) return;

        setAskingQuestion(true);
        try {
            const response = await fetch('/api/ask-question', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ question }),
            });

            const data = await response.json();
            setAnswer(data);
        } catch (error) {
            console.error('Question error:', error);
            alert('Failed to get answer: ' + error);
        } finally {
            setAskingQuestion(false);
        }
    };

    return (
        <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '20px' }}>
            {/* Header */}
            <div style={{ textAlign: 'center', marginBottom: '40px' }}>
                <h1 style={{ fontSize: '2.5rem', fontWeight: 'bold', color: '#1f2937', marginBottom: '10px' }}>
                    🤖 AI Document Search Engine
                </h1>
                <p style={{ color: '#6b7280', fontSize: '1.1rem' }}>
                    Upload documents and ask questions - Powered by Ollama & Qdrant
                </p>
                <div style={{
                    marginTop: '10px',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    backgroundColor: systemStatus.includes('✅') ? '#f0f9ff' : systemStatus.includes('🔄') ? '#fefce8' : '#fef2f2',
                    color: systemStatus.includes('✅') ? '#1e40af' : systemStatus.includes('🔄') ? '#a16207' : '#dc2626',
                    fontSize: '14px',
                    fontWeight: '500'
                }}>
                    {systemStatus}
                    {systemStatus.includes('❌') && (
                        <button
                            onClick={checkSystemStatus}
                            style={{
                                marginLeft: '10px',
                                padding: '4px 8px',
                                backgroundColor: 'transparent',
                                border: '1px solid currentColor',
                                borderRadius: '4px',
                                color: 'inherit',
                                fontSize: '12px',
                                cursor: 'pointer'
                            }}
                        >
                            Retry
                        </button>
                    )}
                </div>
            </div>

            {/* Document Upload Section */}
            <div style={{ backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', padding: '24px', marginBottom: '32px' }}>
                <h2 style={{ fontSize: '1.5rem', fontWeight: '600', marginBottom: '16px', color: '#1f2937' }}>
                    📁 Upload Documents
                </h2>
                <p style={{ color: '#6b7280', marginBottom: '16px' }}>
                    Upload PDF, DOCX, or TXT files to enable AI-powered question answering
                </p>

                {/* System Requirements */}
                <div style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '6px',
                    padding: '12px',
                    marginBottom: '16px',
                    fontSize: '14px'
                }}>
                    <strong>Requirements:</strong>
                    <ul style={{ margin: '8px 0', paddingLeft: '20px' }}>
                        <li>Ollama running on port 11434 (<code>ollama serve</code>)</li>
                        <li>Qdrant running on port 6333 (<code>docker run -p 6333:6333 qdrant/qdrant</code>)</li>
                        <li>An embedding model (<code>ollama pull nomic-embed-text</code>)</li>
                    </ul>
                </div>

                <div style={{ display: 'flex', gap: '16px', alignItems: 'center', marginBottom: '16px' }}>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.docx,.txt,.doc"
                        onChange={handleFileUpload}
                        disabled={uploading}
                        style={{
                            flex: 1,
                            padding: '12px',
                            border: '2px dashed #d1d5db',
                            borderRadius: '6px',
                            backgroundColor: '#f9fafb'
                        }}
                    />
                    {uploading && (
                        <div style={{ color: '#2563eb', fontWeight: '500' }}>
                            ⏳ Processing...
                        </div>
                    )}
                </div>

                {uploadStatus && (
                    <div style={{
                        padding: '12px',
                        borderRadius: '6px',
                        backgroundColor: uploadStatus.includes('✅') ? '#f0fdf4' : uploadStatus.includes('❌') ? '#fef2f2' : '#f0f9ff',
                        color: uploadStatus.includes('✅') ? '#166534' : uploadStatus.includes('❌') ? '#dc2626' : '#1e40af',
                        fontSize: '14px',
                        marginTop: '12px'
                    }}>
                        {uploadStatus}
                    </div>
                )}
            </div>

            {/* AI Question Answering Section */}
            <div style={{ backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', padding: '24px', marginBottom: '32px' }}>
                <h2 style={{ fontSize: '1.5rem', fontWeight: '600', marginBottom: '16px', color: '#1f2937' }}>
                    🤔 Ask Questions About Your Documents
                </h2>
                <div style={{ display: 'flex', gap: '16px', marginBottom: '20px' }}>
                    <input
                        type="text"
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && handleAskQuestion()}
                        placeholder="Ask a question about your uploaded documents..."
                        style={{
                            flex: 1,
                            padding: '12px',
                            border: '1px solid #d1d5db',
                            borderRadius: '6px',
                            fontSize: '16px'
                        }}
                    />
                    <button
                        onClick={handleAskQuestion}
                        disabled={askingQuestion || !question.trim()}
                        style={{
                            backgroundColor: askingQuestion || !question.trim() ? '#9ca3af' : '#7c3aed',
                            color: 'white',
                            padding: '12px 24px',
                            borderRadius: '6px',
                            border: 'none',
                            cursor: askingQuestion || !question.trim() ? 'not-allowed' : 'pointer',
                            fontWeight: '500'
                        }}
                    >
                        {askingQuestion ? '🤔 Thinking...' : '🎯 Ask AI'}
                    </button>
                </div>

                {/* AI Answer */}
                {answer && (
                    <div style={{
                        backgroundColor: '#f0f9ff',
                        border: '1px solid #0ea5e9',
                        borderRadius: '8px',
                        padding: '20px',
                        marginTop: '20px'
                    }}>
                        <h3 style={{ color: '#0369a1', fontWeight: '600', marginBottom: '12px' }}>
                            🤖 AI Answer:
                        </h3>
                        <p style={{ color: '#374151', lineHeight: '1.6', marginBottom: '16px', fontSize: '16px' }}>
                            {answer.answer}
                        </p>

                        {answer.sources.length > 0 && (
                            <div>
                                <h4 style={{ color: '#6b7280', fontWeight: '500', marginBottom: '8px' }}>
                                    📚 Sources:
                                </h4>
                                {answer.sources.map((source, index) => (
                                    <div key={index} style={{
                                        backgroundColor: 'white',
                                        padding: '12px',
                                        borderRadius: '6px',
                                        marginBottom: '8px',
                                        border: '1px solid #e5e7eb'
                                    }}>
                                        <div style={{ fontWeight: '500', color: '#1f2937', marginBottom: '4px' }}>
                                            {source.document} (Relevance: {(parseFloat(source.similarity) * 100).toFixed(1)}%)
                                        </div>
                                        <div style={{ fontSize: '14px', color: '#6b7280' }}>
                                            {source.snippet}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Manual Text Entry */}
            <details style={{ marginBottom: '32px' }}>
                <summary style={{
                    backgroundColor: '#f3f4f6',
                    padding: '12px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: '500'
                }}>
                    ➕ Or Manually Add Text
                </summary>
                <div style={{ backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', padding: '24px', marginTop: '16px' }}>
                    <div>
                        <textarea
                            value={indexText}
                            onChange={(e) => setIndexText(e.target.value)}
                            placeholder="Enter text to index manually..."
                            style={{
                                width: '100%',
                                height: '120px',
                                padding: '12px',
                                border: '1px solid #d1d5db',
                                borderRadius: '6px',
                                marginBottom: '16px',
                                resize: 'vertical'
                            }}
                        />
                        <button
                            onClick={handleIndexDocument}
                            disabled={indexing || !indexText.trim()}
                            style={{
                                backgroundColor: indexing || !indexText.trim() ? '#9ca3af' : '#2563eb',
                                color: 'white',
                                padding: '8px 16px',
                                borderRadius: '6px',
                                border: 'none',
                                cursor: indexing || !indexText.trim() ? 'not-allowed' : 'pointer'
                            }}
                        >
                            {indexing ? 'Indexing...' : '🔍 Index Text'}
                        </button>
                    </div>
                </div>
            </details>

            {/* Traditional Search */}
            <details>
                <summary style={{
                    backgroundColor: '#f3f4f6',
                    padding: '12px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: '500'
                }}>
                    🔍 Traditional Search
                </summary>
                <div style={{ backgroundColor: 'white', borderRadius: '8px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', padding: '24px', marginTop: '16px' }}>
                    <div style={{ display: 'flex', gap: '16px', marginBottom: '20px' }}>
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                            placeholder="Search for similar text..."
                            style={{
                                flex: 1,
                                padding: '12px',
                                border: '1px solid #d1d5db',
                                borderRadius: '6px'
                            }}
                        />
                        <button
                            onClick={handleSearch}
                            disabled={loading || !query.trim()}
                            style={{
                                backgroundColor: loading || !query.trim() ? '#9ca3af' : '#059669',
                                color: 'white',
                                padding: '12px 24px',
                                borderRadius: '6px',
                                border: 'none',
                                cursor: loading || !query.trim() ? 'not-allowed' : 'pointer'
                            }}
                        >
                            {loading ? 'Searching...' : '🔍 Search'}
                        </button>
                    </div>

                    {results && (
                        <div>
                            <h3 style={{ marginBottom: '16px' }}>Search Results:</h3>
                            {results.documents[0]?.length > 0 ? (
                                <div>
                                    {results.documents[0].map((doc, index) => (
                                        <div key={index} style={{
                                            borderLeft: '4px solid #3b82f6',
                                            paddingLeft: '16px',
                                            paddingTop: '12px',
                                            paddingBottom: '12px',
                                            backgroundColor: '#f9fafb',
                                            borderRadius: '0 6px 6px 0',
                                            marginBottom: '16px'
                                        }}>
                                            <div style={{ fontSize: '14px', color: '#059669', fontWeight: '500', marginBottom: '8px' }}>
                                                Similarity: {(1 - (results.distances[0][index] || 0)).toFixed(3)}
                                                <span style={{ color: '#6b7280', marginLeft: '8px' }}>
                                                    ({((1 - (results.distances[0][index] || 0)) * 100).toFixed(1)}% match)
                                                </span>
                                            </div>
                                            <p style={{ color: '#374151', marginBottom: '8px' }}>{doc}</p>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p style={{ color: '#6b7280' }}>No results found.</p>
                            )}
                        </div>
                    )}
                </div>
            </details>
        </div>
);
}