    setLoading(true);
    try {
      const response = await fetchGrammarLesson({
        topic: topicName,
        targetLang: targetLang.name,
        nativeLang: nativeLang.name,
        explanationLang: explanationLang.name,
        level: effectiveLevel,
        includeTranslation,
      });

      const lessonData = normalizeGrammarLesson(response);

      if (!lessonData) {
        throw new Error('Invalid grammar lesson response. Please try again.');
      }

      lessonCache.set(cacheKey, lessonData);
      setLesson(lessonData);

    } catch (err) {
      setErrorCode(
        err instanceof ApiClientError
          ? err.code || String(err.status)
          : null
      );

      setError(
        err instanceof Error
          ? err.message
          : 'Unable to generate grammar lesson.'
      );
    } finally {
      setLoading(false);
    }
