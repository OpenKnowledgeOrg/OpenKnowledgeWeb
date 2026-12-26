import type { Paper } from "../api/types";

/** Real papers with their public Semantic Scholar metadata, chosen for variety, and two made-up ones at the end. */
const ROWS: (Pick<Paper, "id" | "title" | "authors" | "author_count" | "venue" | "year" | "citation_count" | "reference_count" | "open_access" | "ids" | "author_ids"> & { retracted?: true })[] = [
  {
    id: "204838007", title: "Exploring the Limits of Transfer Learning with a Unified Text-to-Text Transformer",
    authors: ["Colin A. Raffel", "Noam Shazeer", "Adam Roberts", "Katherine Lee", "Sharan Narang", "Michael Matena", "Yan-Qi Zhou", "Wei Li", "Peter J. Liu"], author_count: 9,
    venue: "Journal of machine learning research", year: 2019, citation_count: 29236, reference_count: 134, open_access: true,
    ids: { doi: "10.48550/arXiv.1910.10683", arxiv: "1910.10683", pmid: null },
  },
  {
    id: "57375753", title: "A Comprehensive Survey on Graph Neural Networks",
    authors: ["Zong-Han Wu", "Shirui Pan", "Fengwen Chen", "Guodong Long", "Cheng-Qi Zhang", "Philip S. Yu"], author_count: 6,
    venue: "IEEE Transactions on Neural Networks and Learning Systems", year: 2019, citation_count: 13120, reference_count: 207, open_access: true,
    ids: { doi: "10.1109/TNNLS.2020.2978386", arxiv: "1901.00596", pmid: "32217482" },
  },
  {
    id: "52895589", title: "How Powerful are Graph Neural Networks?",
    authors: ["Keyulu Xu", "Weihua Hu", "J. Leskovec", "S. Jegelka"], author_count: 4,
    venue: "International Conference on Learning Representations", year: 2018, citation_count: 11279, reference_count: 44, open_access: true,
    ids: { doi: "10.48550/arXiv.1810.00826", arxiv: "1810.00826", pmid: null },
  },
  {
    id: "94822", title: "Dynamic Graph CNN for Learning on Point Clouds",
    authors: ["Yue Wang", "Yongbin Sun", "Zi-Wei Liu", "S. Sarma", "M. Bronstein", "J. Solomon"], author_count: 6,
    venue: "ACM Transactions on Graphics", year: 2018, citation_count: 8496, reference_count: 95, open_access: true,
    ids: { doi: "10.1145/3326362", arxiv: "1801.07829", pmid: null },
  },
  {
    id: "56517517", title: "Graph Neural Networks: A Review of Methods and Applications",
    authors: ["Jie Zhou", "Ganqu Cui", "Sheng-Ding Hu", "Zhengyan Zhang", "Cheng Yang", "Zhiyuan Liu", "Li-Feng Wang", "Chang-Chang Li", "Maosong Sun"], author_count: 9,
    venue: "AI Open", year: 2018, citation_count: 7909, reference_count: 301, open_access: true,
    ids: { doi: "10.48550/arXiv.1812.08434", arxiv: "1812.08434", pmid: null },
  },
  {
    id: "205572964", title: "A guide to deep learning in healthcare",
    authors: ["A. Esteva", "Alexandre Robicquet", "B. Ramsundar", "V. Kuleshov", "M. DePristo", "Katherine Chou", "Claire Cui", "G. Corrado", "S. Thrun", "J. Dean"], author_count: 10,
    venue: "Nature Medicine", year: 2019, citation_count: 5487, reference_count: 64, open_access: false,
    ids: { doi: "10.1038/s41591-018-0316-z", arxiv: null, pmid: "30617335" },
  },
  {
    id: "225076220", title: "Graph Contrastive Learning with Augmentations",
    authors: ["Yuning You", "Tianlong Chen", "Yongduo Sui", "Ting Chen", "Zhang-Yang Wang", "Yang Shen"], author_count: 6,
    venue: "Neural Information Processing Systems", year: 2020, citation_count: 3223, reference_count: 67, open_access: false,
    ids: { doi: "10.48550/arXiv.2010.13902", arxiv: "2010.13902", pmid: null },
  },
  {
    id: "231418897", title: "E(3)-equivariant graph neural networks for data-efficient and accurate interatomic potentials",
    authors: ["Simon L. Batzner", "Albert Musaelian", "Li-Xin Sun", "M. Geiger", "J. Mailoa", "M. Kornbluth", "Nicola Molinari", "Tess E. Smidt", "B. Kozinsky"], author_count: 9,
    venue: "Nature Communications", year: 2021, citation_count: 2826, reference_count: 67, open_access: true,
    ids: { doi: "10.1038/s41467-022-29939-5", arxiv: "2101.03164", pmid: "35508450" },
  },
  {
    id: "249400681", title: "Robust deep learning based protein sequence design using ProteinMPNN",
    authors: ["J. Dauparas", "I. Anishchenko", "N. Bennett", "H. Bai", "R. Ragotte", "L. Milles", "B. Wicky", "A. Courbet", "R. D. de Haas", "N. Bethel"], author_count: 22,
    venue: "bioRxiv", year: 2022, citation_count: 2557, reference_count: 37, open_access: true,
    ids: { doi: "10.1126/science.add2187", arxiv: null, pmid: "36108050" },
  },
  {
    id: "202572927", title: "GNNExplainer: Generating Explanations for Graph Neural Networks",
    authors: ["R. Ying", "Dylan Bourgeois", "Jia-Xuan You", "M. Zitnik", "J. Leskovec"], author_count: 5,
    venue: "Neural Information Processing Systems", year: 2019, citation_count: 2356, reference_count: 62, open_access: false,
    ids: { doi: null, arxiv: "1903.03894", pmid: "32265580" },
  },
  {
    id: "213085920", title: "Strategies for Pre-training Graph Neural Networks",
    authors: ["Weihua Hu", "Bowen Liu", "Joseph Gomes", "M. Zitnik", "Percy Liang", "V. Pande", "J. Leskovec"], author_count: 7,
    venue: "International Conference on Learning Representations", year: 2019, citation_count: 2139, reference_count: 91, open_access: false,
    ids: { doi: null, arxiv: "1905.12265", pmid: null },
  },
  {
    id: "265104899", title: "Do Transformers Really Perform Badly for Graph Representation?",
    authors: ["Chengxuan Ying", "Tianle Cai", "Sheng-Jie Luo", "Shuxin Zheng", "Guolin Ke", "Di He", "Yanming Shen", "Tie-Yan Liu"], author_count: 8,
    venue: "Neural Information Processing Systems", year: 2021, citation_count: 1830, reference_count: 56, open_access: false,
    ids: { doi: null, arxiv: null, pmid: null },
  },
  {
    id: "225062001", title: "Beyond Homophily in Graph Neural Networks: Current Limitations and Effective Designs",
    authors: ["Jiong Zhu", "Yujun Yan", "Lingxiao Zhao", "Mark Heimann", "L. Akoglu", "Danai Koutra"], author_count: 6,
    venue: "Neural Information Processing Systems", year: 2020, citation_count: 1616, reference_count: 48, open_access: false,
    ids: { doi: null, arxiv: null, pmid: null },
  },
  {
    id: "222130583", title: "Adaptive Universal Generalized PageRank Graph Neural Network",
    authors: ["Eli Chien", "Jian-Hao Peng", "Pan Li", "O. Milenkovic"], author_count: 4,
    venue: "International Conference on Learning Representations", year: 2020, citation_count: 1173, reference_count: 60, open_access: false,
    ids: { doi: null, arxiv: "2006.07988", pmid: null },
  },
  {
    id: "235313679", title: "Offline Reinforcement Learning as One Big Sequence Modeling Problem",
    authors: ["Michael Janner", "Qi-Yang Li", "S. Levine"], author_count: 3,
    venue: "Neural Information Processing Systems", year: 2021, citation_count: 1012, reference_count: 71, open_access: false,
    ids: { doi: null, arxiv: "2106.02039", pmid: null },
  },
  {
    id: "258331581", title: "Learning agile soccer skills for a bipedal robot with deep reinforcement learning",
    authors: ["Tuomas Haarnoja", "Ben Moran", "Guy Lever", "Sandy H. Huang", "Dhruva Tirumala", "Jan Humplik", "Markus Wulfmeier", "S. Tunyasuvunakool", "Noah Y. Siegel", "Roland Hafner"], author_count: 28,
    venue: "Science Robotics", year: 2023, citation_count: 353, reference_count: 132, open_access: true,
    ids: { doi: "10.1126/scirobotics.adi8022", arxiv: "2304.13653", pmid: "38598610" },
  },
  {
    id: "59959504", title: "The effect of open access and downloads ('hits') on citation impact: a bibliography of studies",
    authors: ["S. Hitchcock"], author_count: 1,
    venue: null, year: 2004, citation_count: 223, reference_count: 0, open_access: false,
    ids: { doi: null, arxiv: null, pmid: null },
  },
  {
    id: "226358087", title: "Do open access journal articles experience a citation advantage? Results and methodological reflections of an application of multiple measures to an analysis by WoS subject areas",
    authors: ["I. Basson", "J. Blanckenberg", "H. Prozesky"], author_count: 3,
    venue: "Scientometrics", year: 2020, citation_count: 57, reference_count: 45, open_access: true,
    ids: { doi: "10.1007/s11192-020-03734-9", arxiv: null, pmid: null },
  },
  {
    id: "203987235", title: "The open access citation premium may depend on the openness and inclusiveness of the indexing database, but the relationship is controversial because it is ambiguous where the open access boundary lies",
    authors: ["Sergio Copiello"], author_count: 1,
    venue: "Scientometrics", year: 2019, citation_count: 14, reference_count: 122, open_access: false,
    ids: { doi: "10.1007/s11192-019-03221-w", arxiv: null, pmid: null },
  },
  {
    id: "1", title: "A made-up paper that was retracted",
    authors: ["Ada Example", "Ben Example"], author_ids: ["1", "2"], author_count: 2,
    venue: "Journal of Examples", year: 2021, citation_count: 3, reference_count: 12, open_access: true,
    ids: { doi: null, arxiv: null, pmid: null }, retracted: true,
  },
  {
    id: "2", title: "A made-up paper about learning with nothing else known",
    authors: null, author_count: null,
    venue: null, year: null, citation_count: null, reference_count: null, open_access: null,
    ids: { doi: null, arxiv: null, pmid: null },
  },
];

export const PAPERS: Paper[] = ROWS.map((row) => ({
  retracted: null, ...row,
  abstract: null, abstract_source: null, tldr: null, text_hidden: true, source: "s2", release: "example", licence: null,
}));
