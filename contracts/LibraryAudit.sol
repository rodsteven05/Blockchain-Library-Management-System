// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title LibraryAudit
 * @notice Smart contract for immutable library transaction records
 * @dev Used by BlockLib Library Management System
 */
contract LibraryAudit {
    
    struct Transaction {
        string bookId;
        string borrower;
        uint256 timestamp;
        string txType;
        string txId;
    }
    
    // Mapping: bookId => array of transactions
    mapping(string => Transaction[]) public borrowHistory;
    
    // Events for off-chain indexing
    event BorrowRecorded(
        string indexed bookId, 
        string indexed borrower, 
        uint256 timestamp, 
        string txType, 
        string txId
    );
    
    event ReturnRecorded(
        string indexed bookId, 
        string indexed borrower, 
        uint256 timestamp, 
        string txType, 
        string txId
    );
    
    event FineRecorded(
        string indexed bookId, 
        string indexed borrower, 
        uint256 amount, 
        uint256 timestamp
    );
    
    /**
     * @notice Record a book borrow on the blockchain
     * @param bookId Unique identifier of the book
     * @param borrower Address/name of the borrower
     * @param timestamp Unix timestamp of the transaction
     * @param txId Unique transaction ID from off-chain system
     */
    function recordBorrow(
        string memory bookId, 
        string memory borrower, 
        uint256 timestamp, 
        string memory txId
    ) external {
        borrowHistory[bookId].push(Transaction(
            bookId, 
            borrower, 
            timestamp, 
            "borrow", 
            txId
        ));
        
        emit BorrowRecorded(bookId, borrower, timestamp, "borrow", txId);
    }
    
    /**
     * @notice Record a book return on the blockchain
     * @param bookId Unique identifier of the book
     * @param borrower Address/name of the borrower
     * @param timestamp Unix timestamp of the transaction
     * @param txId Unique transaction ID from off-chain system
     */
    function recordReturn(
        string memory bookId, 
        string memory borrower, 
        uint256 timestamp, 
        string memory txId
    ) external {
        borrowHistory[bookId].push(Transaction(
            bookId, 
            borrower, 
            timestamp, 
            "return", 
            txId
        ));
        
        emit ReturnRecorded(bookId, borrower, timestamp, "return", txId);
    }
    
    /**
     * @notice Record a fine on the blockchain
     * @param bookId Unique identifier of the book
     * @param borrower Address/name of the borrower
     * @param amount Fine amount in wei (smallest unit)
     * @param timestamp Unix timestamp of the fine
     */
    function recordFine(
        string memory bookId, 
        string memory borrower, 
        uint256 amount, 
        uint256 timestamp
    ) external {
        emit FineRecorded(bookId, borrower, amount, timestamp);
    }
    
    /**
     * @notice Get all borrow history for a specific book
     * @param bookId Unique identifier of the book
     * @return Array of Transaction structs
     */
    function getBorrowHistory(string memory bookId) 
        external 
        view 
        returns (Transaction[] memory) 
    {
        return borrowHistory[bookId];
    }
    
    /**
     * @notice Get transaction count for a book
     * @param bookId Unique identifier of the book
     * @return Number of transactions recorded for this book
     */
    function getTransactionCount(string memory bookId) 
        external 
        view 
        returns (uint256) 
    {
        return borrowHistory[bookId].length;
    }
}
