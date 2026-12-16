// Learning-track questions and topics share a source with their chapter slug.
export const activeSource = "source NOT IN (SELECT 'learning-track:' || substr(id,7) FROM materials WHERE kind='archived-guide')";
